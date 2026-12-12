import tempfile
import unittest
from pathlib import Path

from PIL import Image

import publish_chain_logos as job


class ChainLogoFilesTest(unittest.TestCase):
    def folder(self, files: dict[str, tuple[int, int]]) -> Path:
        folder = Path(tempfile.mkdtemp())
        for name, size in files.items():
            Image.new("RGB", size, "white").save(folder / name)
        return folder

    def test_repository_logos_are_valid(self):
        files = job.logo_files(job.FOLDER, job.known_chains())
        self.assertIn("lidl", files)
        self.assertGreaterEqual(len(files), 9)

    def test_rejects_unknown_chain_small_or_not_square(self):
        for name, size in {"unbekannt.png": (256, 256), "lidl.png": (100, 100), "rewe.png": (256, 200)}.items():
            with self.assertRaises(SystemExit):
                job.logo_files(self.folder({name: size}), {"lidl", "rewe"})

    def test_rejects_other_formats(self):
        folder = self.folder({})
        (folder / "lidl.svg").write_text("<svg/>", encoding="utf-8")
        with self.assertRaises(SystemExit):
            job.logo_files(folder, {"lidl"})

    def test_path_changes_with_content(self):
        first = job.storage_path("lidl", b"a", ".png")
        self.assertRegex(first, r"^lidl-[0-9a-f]{10}\.png$")
        self.assertNotEqual(first, job.storage_path("lidl", b"b", ".png"))


if __name__ == "__main__":
    unittest.main()
