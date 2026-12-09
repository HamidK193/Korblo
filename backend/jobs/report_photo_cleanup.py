"""Private moderation photos: Storage API only, never DELETE storage.objects.

Enumeration finishes before mutation so offset pagination cannot skip deleted rows.
Auth lookup failures never count as a deleted account. Logs contain counters only.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta
from uuid import UUID

from agent_common import get_supabase_client, is_dry_run

BUCKET = "price-report-photos"
# Private Belegfotos: (Bucket, Tabelle mit photo_path und reviewed_at).
PHOTO_STORES = ((BUCKET, "price_reports"), ("feedback-photos", "product_feedback"),
                ("receipt-photos", "receipts"))
PAGE_SIZE = 100
DELETE_BATCH_SIZE = 100


def timestamp(value):
    if not isinstance(value, str):
        raise ValueError("timestamp missing")
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("timestamp needs timezone")
    return parsed.astimezone(UTC)


def valid_uid(value):
    try:
        return str(UUID(value)) == value
    except (ValueError, TypeError, AttributeError):
        return False


def list_objects(bucket, prefix):
    """Snapshot one directory, sorted consistently for offset-based Storage v1."""
    result = []
    offset = 0
    while True:
        page = bucket.list(prefix, {
            "limit": PAGE_SIZE, "offset": offset,
            "sortBy": {"column": "name", "order": "asc"},
        })
        if not isinstance(page, list):
            raise ValueError("invalid storage response")
        result.extend(page)
        if len(page) < PAGE_SIZE:
            return result
        offset += len(page)


def report_photos(client, table="price_reports"):
    result = defaultdict(list)
    offset = 0
    while True:
        rows = (client.table(table).select("id,photo_path,reviewed_at")
                .not_.is_("photo_path", "null").order("id")
                .range(offset, offset + PAGE_SIZE - 1).execute().data)
        if not isinstance(rows, list):
            raise ValueError("invalid report response")
        for row in rows:
            result[row["photo_path"]].append(row)
        if len(rows) < PAGE_SIZE:
            return result
        offset += len(rows)


def account_deleted(client, uid):
    try:
        response = client.auth.admin.get_user_by_id(uid)
    except Exception as error:
        # Only this explicit Auth response establishes absence. In particular,
        # a generic HTTP 404 (proxy/route) or timeout must not trigger deletion.
        if getattr(error, "code", None) == "user_not_found" and getattr(error, "status", None) == 404:
            return True
        raise
    if getattr(getattr(response, "user", None), "id", None) != uid:
        raise ValueError("invalid auth response")
    return False


def cleanup(client, *, now=None, dry_run=False, bucket_name=BUCKET, table="price_reports"):
    now = now or datetime.now(UTC)
    counters = Counter(objects=0, candidates=0, deleted=0, cleared=0,
                       would_clear=0, errors=0, dry_run=int(dry_run))

    def error(kind, count=1):
        counters["errors"] += count
        counters[kind + "_errors"] += count
        print(f"{kind}_errors={count}")

    try:
        bucket = client.storage.from_(bucket_name)
        references = report_photos(client, table)
        roots = list_objects(bucket, "")
    except Exception:
        error("enumeration")
        return counters

    # Include dangling DB references even when the virtual Storage folder no
    # longer exists. Freeze the root list before removing any folders.
    by_owner = defaultdict(dict)
    for path, rows in references.items():
        by_owner[path.split("/", 1)[0]][path] = rows
    owners = set(by_owner)
    for root in roots:
        if root.get("id") is not None or not valid_uid(root.get("name")):
            error("layout")
            continue
        owners.add(root["name"])

    cutoff = now - timedelta(days=30)
    orphan_cutoff = now - timedelta(hours=48)
    for uid in sorted(owners):
        if not valid_uid(uid):
            error("layout")
            continue
        try:
            deleted_account = account_deleted(client, uid)
        except Exception:
            error("auth")
            continue
        try:
            objects = list_objects(bucket, uid)
        except Exception:
            error("listing")
            continue

        candidates = []
        for obj in objects:
            counters["objects"] += 1
            name = obj.get("name")
            if not isinstance(name, str) or "/" in name or obj.get("id") is None:
                error("layout")
                continue
            path = f"{uid}/{name}"
            refs = references.get(path, [])
            try:
                expired = not deleted_account and bool(refs) and all(
                    row.get("reviewed_at") is not None and timestamp(row["reviewed_at"]) < cutoff
                    for row in refs)
                orphan = not refs and not deleted_account and timestamp(obj.get("created_at")) < orphan_cutoff
                if orphan:
                    # A report may have arrived while the bucket was being
                    # enumerated. Recheck immediately before scheduling removal.
                    rows = (client.table(table).select("id")
                            .eq("photo_path", path).limit(1).execute().data)
                    if not isinstance(rows, list):
                        raise ValueError("invalid report response")
                    orphan = not rows
                if deleted_account or expired or orphan:
                    candidates.append(path)
            except Exception:
                error("object")

        counters["candidates"] += len(candidates)
        successful = set()

        def remove(paths):
            try:
                response = bucket.remove(paths)
                if not isinstance(response, list):
                    raise ValueError("invalid remove response")
                removed = {row.get("name") for row in response}
                confirmed = set(paths) & removed
                successful.update(confirmed)
                counters["deleted"] += len(confirmed)
                # A response can omit absent objects or partially deleted keys.
                # Confirm absence instead of clearing references on assumption.
                for path in set(paths) - confirmed:
                    folder, name = path.split("/", 1)
                    remaining = list_objects(bucket, folder)
                    if not any(row.get("name") == name for row in remaining):
                        successful.add(path)
                    elif len(paths) > 1:
                        remove([path])
                    else:
                        error("remove")
            except Exception:
                if len(paths) > 1:
                    for path in paths:
                        remove([path])
                else:
                    error("remove")

        if not dry_run:
            for offset in range(0, len(candidates), DELETE_BATCH_SIZE):
                remove(candidates[offset:offset + DELETE_BATCH_SIZE])

        # Clear only after successful Storage removal, or when enumeration
        # established that the object was already absent (retry after DB error).
        existing = {f"{uid}/{obj.get('name')}" for obj in objects}
        removable = set(candidates) if dry_run else successful
        for path, rows in by_owner[uid].items():
            try:
                expired = not deleted_account and all(
                    row.get("reviewed_at") is not None and timestamp(row["reviewed_at"]) < cutoff
                    for row in rows)
                if not deleted_account and not expired:
                    continue
                if path in existing and path not in removable:
                    continue
                if dry_run:
                    counters["would_clear"] += len(rows)
                    continue
                query = client.table(table).update({"photo_path": None}).eq("photo_path", path)
                if not deleted_account:
                    query = query.lt("reviewed_at", cutoff.isoformat())
                result = query.execute().data
                if not isinstance(result, list):
                    raise ValueError("invalid update response")
                counters["cleared"] += len(result)
            except Exception:
                error("reference")
    return counters


def main():
    try:
        client = get_supabase_client()
        if client is None:
            raise ValueError("credentials missing")
        counters = Counter()
        for bucket_name, table in PHOTO_STORES:
            counters.update(cleanup(client, dry_run=is_dry_run(), bucket_name=bucket_name, table=table))
    except Exception:
        print("configuration_errors=1 errors=1")
        return 1
    print(" ".join(f"{key}={value}" for key, value in sorted(counters.items())))
    return 1 if counters["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
