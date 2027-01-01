"""Offline tests for the one permitted App Store build relationship."""

import contextlib
import io
import unittest

from store_build import APP, Stop, run


class Fixture:
    def __init__(self):
        self.app = {"type": "apps", "id": APP, "attributes": {"bundleId": "de.korblo.app"}}
        self.version = {"versionString": "1.0.1", "platform": "IOS",
                        "appVersionState": "PREPARE_FOR_SUBMISSION", "releaseType": "MANUAL"}
        self.build = {"version": "20", "processingState": "VALID", "buildAudienceType": "APP_STORE_ELIGIBLE",
                      "expired": False, "usesNonExemptEncryption": False}
        self.attached = None
        self.writes = []
        self.write_effective = True
        self.copies = 1

    def call(self, method, path, params=None, body=None):
        if method == "GET" and path == f"/apps/{APP}":
            return 200, {"data": self.app}
        if method == "GET" and path == f"/apps/{APP}/appStoreVersions":
            return 200, {"data": [{"type": "appStoreVersions", "id": "draft", "attributes": self.version}]}
        if method == "GET" and path == "/builds":
            assert params["filter[app]"] == APP and params["filter[version]"] == "20"
            assert params["filter[preReleaseVersion.version]"] == "1.0.1"
            assert params["filter[preReleaseVersion.platform]"] == "IOS"
            assert params["filter[processingState]"] == "PROCESSING,FAILED,INVALID,VALID"
            return 200, {"data": [{"type": "builds", "id": "candidate", "attributes": self.build}] * self.copies}
        assert path == "/appStoreVersions/draft/relationships/build"
        if method == "GET":
            return 200, {"data": self.attached}
        assert method == "PATCH" and body == {"data": {"type": "builds", "id": "candidate"}}
        self.writes.append(body)
        if self.write_effective:
            self.attached = body["data"]
        return 204, {}


class StoreBuildTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))

    def test_status_and_repeat_are_read_only(self):
        api = Fixture()
        run(api, "status")
        self.assertFalse(api.writes)
        run(api, "attach")
        run(api, "attach")
        self.assertEqual(len(api.writes), 1)

    def test_abort_before_writing(self):
        for field, rejected in {
            "app": {"attributes": {"bundleId": "other"}},
            "version": {"versionString": "1.0", "platform": "TV_OS", "releaseType": "AFTER_APPROVAL",
                        "appVersionState": "READY_FOR_REVIEW"},
            "build": {"version": "19", "expired": True, "processingState": "PROCESSING",
                      "buildAudienceType": "INTERNAL_ONLY", "usesNonExemptEncryption": None},
        }.items():
            for name, value in rejected.items():
                with self.subTest(field=name):
                    api = Fixture()
                    getattr(api, field)[name] = value
                    with self.assertRaises(Stop):
                        run(api, "attach")
                    self.assertFalse(api.writes)

    def test_reject_ambiguity_existing_build_and_unknown_action(self):
        for name, value in (("copies", 0), ("copies", 2), ("attached", {"type": "builds", "id": "old"})):
            api = Fixture()
            setattr(api, name, value)
            with self.assertRaises(Stop):
                run(api, "attach")
            self.assertFalse(api.writes)
        with self.assertRaises(Stop):
            run(Fixture(), "submit")

    def test_failed_read_back_stops(self):
        api = Fixture()
        api.write_effective = False
        with self.assertRaises(Stop):
            run(api, "attach")
        self.assertEqual(len(api.writes), 1)

    def test_processing_builds_are_never_attached(self):
        for state in ("PROCESSING", "FAILED", "INVALID"):
            api = Fixture()
            api.build["processingState"] = state
            with self.assertRaisesRegex(Stop, f"Bearbeitungsstatus {state}"):
                run(api, "attach")
            self.assertFalse(api.writes)


if __name__ == "__main__":
    unittest.main()
