import contextlib
import io
import unittest
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock, call, patch

import report_photo_cleanup as job

NOW = datetime(2026, 11, 29, 12, tzinfo=UTC)
UID = "00000000-0000-4000-8000-000000000001"
OTHER = "00000000-0000-4000-8000-000000000002"


class AuthError(Exception):
    def __init__(self, code="user_not_found", status=404):
        super().__init__("private uid must never be logged")
        self.code, self.status = code, status


def photo(index=1, *, uid=UID, age=timedelta(days=3)):
    return {"id": str(index), "name": f"{uid}/{index:036d}.jpg",
            "created_at": (NOW - age).isoformat()}


def report(obj, *, reviewed=None, index=1):
    return {"id": str(index), "photo_path": obj["name"],
            "reviewed_at": reviewed.isoformat() if reviewed else None}


class Query:
    def __init__(self, db):
        self.db, self.filters, self.bounds, self.values = db, [], None, None

    def select(self, *_):
        return self

    @property
    def not_(self):
        return self

    def is_(self, column, value):
        self.filters.append(lambda row: row.get(column) is not None)
        return self

    def order(self, *_):
        return self

    def range(self, first, last):
        self.bounds = (first, last + 1)
        self.db.report_pages.append((first, last))
        return self

    def limit(self, count):
        self.bounds = (0, count)
        return self

    def eq(self, column, value):
        self.filters.append(lambda row: row.get(column) == value)
        return self

    def lt(self, column, value):
        self.filters.append(lambda row: row.get(column) is not None and
                            job.timestamp(row[column]) < job.timestamp(value))
        return self

    def update(self, values):
        self.values = values
        self.db.update_calls += 1
        return self

    def execute(self):
        if self.db.read_error and self.values is None:
            raise RuntimeError("private read failure")
        if self.db.new_reference and self.bounds == (0, 1):
            self.db.reports.append(self.db.new_reference)
            self.db.new_reference = None
        rows = sorted([row for row in self.db.reports if all(f(row) for f in self.filters)],
                      key=lambda row: row["id"])
        if self.bounds:
            rows = rows[slice(*self.bounds)]
        if self.values is not None:
            if self.db.update_error:
                raise RuntimeError("private write failure")
            for row in rows:
                row.update(self.values)
        return SimpleNamespace(data=[dict(row) for row in rows])


class Backend:
    def __init__(self, objects=(), reports=(), *, deleted=()):
        self.objects = {obj["name"]: dict(obj) for obj in objects}
        self.reports = [dict(row) for row in reports]
        self.deleted = set(deleted)
        self.auth_errors, self.list_errors, self.remove_errors = {}, set(), set()
        self.update_calls, self.report_pages = 0, []
        self.update_error = self.read_error = self.batch_error = False
        self.partial_remove = False
        self.new_reference = None
        self.client, self.bucket = Mock(), Mock()
        self.client.table.side_effect = self.table
        self.client.storage.from_.return_value = self.bucket
        self.bucket.list.side_effect = self.list
        self.bucket.remove.side_effect = self.remove
        self.client.auth.admin.get_user_by_id.side_effect = self.user

    def table(self, name):
        assert name == "price_reports", name
        return Query(self)

    def user(self, uid):
        if uid in self.auth_errors:
            raise self.auth_errors[uid]
        if uid in self.deleted:
            raise AuthError()
        return SimpleNamespace(user=SimpleNamespace(id=uid))

    def list(self, prefix, options):
        if prefix in self.list_errors:
            raise RuntimeError("private listing failure")
        if not prefix:
            rows = [{"name": owner, "id": None} for owner in
                    sorted({key.split("/")[0] for key in self.objects})]
        else:
            rows = [dict(obj, name=key.split("/", 1)[1]) for key, obj in sorted(self.objects.items())
                    if key.startswith(prefix + "/")]
        offset, limit = options["offset"], options["limit"]
        return rows[offset:offset + limit]

    def remove(self, paths):
        if self.batch_error and len(paths) > 1:
            raise RuntimeError("batch failed")
        if any(path in self.remove_errors for path in paths):
            raise RuntimeError("private object failure")
        if self.partial_remove:
            return []
        return [self.objects.pop(path) for path in paths if path in self.objects]

    def run(self, **kwargs):
        with contextlib.redirect_stdout(io.StringIO()) as output:
            result = job.cleanup(self.client, now=NOW, **kwargs)
        assert UID not in output.getvalue() and OTHER not in output.getvalue()
        assert "private" not in output.getvalue()
        return result


class PhotoCleanupTests(unittest.TestCase):
    def test_orphans_strict_48h_boundary_and_uses_creation_not_update(self):
        exact = photo(1, age=timedelta(hours=48))
        old = photo(2, age=timedelta(hours=48, microseconds=1))
        old["updated_at"] = NOW.isoformat()
        fresh = photo(3, age=timedelta(hours=47))
        db = Backend([exact, old, fresh])
        result = db.run()
        self.assertEqual(result["deleted"], 1)
        self.assertEqual(set(db.objects), {exact["name"], fresh["name"]})

    def test_reviewed_strict_30d_boundary_unreviewed_references_stay(self):
        objects = [photo(i, age=timedelta(days=100)) for i in range(1, 5)]
        rows = [report(objects[0], reviewed=NOW - timedelta(days=30), index=1),
                report(objects[1], reviewed=NOW - timedelta(days=30, microseconds=1), index=2),
                report(objects[2], index=3),
                report(objects[3], reviewed=NOW + timedelta(days=1), index=4)]
        db = Backend(objects, rows)
        result = db.run()
        self.assertEqual((result["deleted"], result["cleared"]), (1, 1))
        self.assertIsNone(db.reports[1]["photo_path"])
        self.assertEqual(len(db.objects), 3)

    def test_deleted_account_deletes_recent_photos_and_clears_dangling_references(self):
        obj, absent = photo(age=timedelta(seconds=1)), photo(2)
        db = Backend([obj], [report(obj), report(absent, index=2)], deleted=[UID])
        result = db.run()
        self.assertEqual((result["deleted"], result["cleared"]), (1, 2))
        self.assertTrue(all(row["photo_path"] is None for row in db.reports))

    def test_deleted_account_without_any_storage_folder_still_clears_reference(self):
        db = Backend([], [report(photo())], deleted=[UID])
        self.assertEqual(db.run()["cleared"], 1)

    def test_auth_failures_and_ambiguous_responses_never_delete(self):
        for error in (AuthError("unexpected", 404), AuthError("user_not_found", 403), RuntimeError("private")):
            db = Backend([photo()])
            db.auth_errors[UID] = error
            result = db.run()
            self.assertEqual(result["errors"], 1)
            db.bucket.remove.assert_not_called()
        db = Backend([photo()])
        db.client.auth.admin.get_user_by_id.side_effect = None
        db.client.auth.admin.get_user_by_id.return_value = SimpleNamespace(user=None)
        self.assertEqual(db.run()["errors"], 1)
        db.bucket.remove.assert_not_called()

    def test_dry_run_reads_and_counts_but_never_removes_or_updates(self):
        obj = photo()
        db = Backend([obj], [report(obj)], deleted=[UID])
        result = db.run(dry_run=True)
        self.assertEqual((result["candidates"], result["would_clear"]), (1, 1))
        self.assertEqual((result["deleted"], result["cleared"], db.update_calls), (0, 0, 0))
        db.bucket.remove.assert_not_called()

    def test_paginates_reports_and_objects_before_deleting_in_max_100_blocks(self):
        objects = [photo(i) for i in range(1, 206)]
        db = Backend(objects, [report(obj, index=i) for i, obj in enumerate(objects)], deleted=[UID])
        result = db.run()
        self.assertEqual((result["objects"], result["deleted"], result["cleared"]), (205, 205, 205))
        self.assertEqual([len(call.args[0]) for call in db.bucket.remove.call_args_list], [100, 100, 5])
        self.assertEqual([first for first, _ in db.report_pages], [0, 100, 200])
        self.assertEqual([call.args[1]["offset"] for call in db.bucket.list.call_args_list
                          if call.args[0] == UID], [0, 100, 200])

    def test_root_pagination_does_not_skip_disappearing_folders(self):
        objects = [photo(uid=f"{i:08x}-0000-4000-8000-000000000001") for i in range(1, 103)]
        db = Backend(objects)
        self.assertEqual(db.run()["deleted"], 102)
        self.assertEqual([call.args[1]["offset"] for call in db.bucket.list.call_args_list
                          if call.args[0] == ""], [0, 100])

    def test_failed_batch_retries_each_object_and_keeps_failed_reference(self):
        first, second = photo(), photo(2)
        db = Backend([first, second], [report(first), report(second, index=2)], deleted=[UID])
        db.batch_error = True
        db.remove_errors.add(first["name"])
        result = db.run()
        self.assertEqual((result["errors"], result["deleted"], result["cleared"]), (1, 1, 1))
        self.assertEqual(db.reports[0]["photo_path"], first["name"])
        self.assertIsNone(db.reports[1]["photo_path"])

    def test_partial_response_is_not_assumed_deleted(self):
        obj = photo()
        db = Backend([obj], [report(obj)], deleted=[UID])
        db.partial_remove = True
        result = db.run()
        self.assertEqual((result["errors"], result["cleared"]), (1, 0))

    def test_update_failure_is_retryable_after_object_removed(self):
        obj = photo()
        db = Backend([obj], [report(obj, reviewed=NOW - timedelta(days=31))])
        db.update_error = True
        self.assertEqual(db.run()["errors"], 1)
        self.assertFalse(db.objects)
        db.update_error = False
        self.assertEqual(db.run()["cleared"], 1)

    def test_new_report_during_enumeration_protects_orphan(self):
        obj = photo()
        db = Backend([obj])
        db.new_reference = report(obj)
        self.assertEqual(db.run()["candidates"], 0)
        db.bucket.remove.assert_not_called()

    def test_listing_failure_does_not_stop_other_owner(self):
        db = Backend([photo(), photo(uid=OTHER)])
        db.list_errors.add(UID)
        result = db.run()
        self.assertEqual((result["errors"], result["deleted"]), (1, 1))

    def test_reference_read_failure_aborts_deletion(self):
        db = Backend([photo()])
        db.read_error = True
        self.assertEqual(db.run()["errors"], 1)
        db.bucket.remove.assert_not_called()

    def test_invalid_object_timestamp_errors_without_exposing_path(self):
        obj, second = photo(), photo(2)
        obj["created_at"] = "invalid"
        db = Backend([obj, second])
        result = db.run()
        self.assertEqual((result["errors"], result["deleted"]), (1, 1))

    def test_shared_photo_with_unreviewed_report_is_kept(self):
        obj = photo()
        db = Backend([obj], [report(obj, reviewed=NOW - timedelta(days=31)), report(obj, index=2)])
        self.assertEqual(db.run()["candidates"], 0)

    def test_receipt_photos_are_cleaned_like_report_photos(self):
        self.assertIn(("receipt-photos", "receipts"), job.PHOTO_STORES)
        obj = photo()
        db = Backend([obj], [report(obj, reviewed=NOW - timedelta(days=31))])
        db.table = lambda name: (self.assertEqual(name, "receipts"), Query(db))[1]
        db.client.table.side_effect = db.table
        result = db.run(bucket_name="receipt-photos", table="receipts")
        self.assertEqual((result["deleted"], result["cleared"]), (1, 1))
        db.client.storage.from_.assert_called_with("receipt-photos")
        self.assertIsNone(db.reports[0]["photo_path"])

    def test_main_exit_status_and_environment_dry_run(self):
        with contextlib.redirect_stdout(io.StringIO()), \
                patch.object(job, "get_supabase_client", return_value=Mock()) as client, \
                patch.object(job, "cleanup", return_value={"errors": 1}) as cleanup, \
                patch.dict("os.environ", {"PRICEFUCHS_DRY_RUN": "true"}):
            self.assertEqual(job.main(), 1)
            self.assertEqual(cleanup.call_args_list, [
                call(client.return_value, dry_run=True, bucket_name="price-report-photos", table="price_reports"),
                call(client.return_value, dry_run=True, bucket_name="feedback-photos", table="product_feedback"),
                call(client.return_value, dry_run=True, bucket_name="receipt-photos", table="receipts"),
            ])
            cleanup.return_value = {"errors": 0}
            self.assertEqual(job.main(), 0)
        with patch.object(job, "get_supabase_client", return_value=None), \
                contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(job.main(), 1)


if __name__ == "__main__":
    unittest.main()
