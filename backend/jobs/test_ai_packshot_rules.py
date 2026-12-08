"""Regeln der Schriftprüfung für KI-Packshots (backend/jobs/kaggle/ai_packshot_kernel.py).

Fälle aus den ersten Läufen (08.12.2026): echte Fehler müssen auffallen, harmlose
Abweichungen (Leerzeichen, Akzente, Einzahl/Mehrzahl) nicht.
"""
import importlib.util
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "ai_packshot_kernel", Path(__file__).resolve().parent / "kaggle" / "ai_packshot_kernel.py")
kernel = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(kernel)


def flagged(ki, before, names=()):
    typos, _ = kernel.verdict(ki, before, list(names))
    return typos


class TextRules(unittest.TestCase):
    def test_typos_are_flagged(self):
        self.assertEqual(flagged(["Ehrmann", "Almigurt"], ["Ehrmann", "Almighurt"]), ["almigurt"])
        self.assertEqual(flagged(["MONSTE", "ENERGY"], ["MONSTER", "ENERGY"]), ["monste"])
        self.assertEqual(flagged(["REWE", "Bio", "WALNUSSKEENE"], ["REWE", "Bio", "WALNUSSKERNE"]), ["walnusskeene"])
        self.assertEqual(flagged(["Kävina", "SCHOTTLADE"], ["Karina", "SCHOKOLADE"]), ["kävina", "schottlade"])

    def test_wrong_amount_and_missing_text(self):
        self.assertEqual(flagged(["Grießtraum", "250g"], ["Grießtraum", "115g"]), ["Menge 250g"])
        self.assertEqual(flagged([], ["Milbona", "Gouda"]), ["keine Schrift erkannt"])

    def test_invented_words(self):
        typos = flagged(["Murocall", "Keramtbec", "300ml"], ["Miracoli", "Klassiker", "Spaghetti"],
                        ["Mars Miracoli 610.4g"])
        self.assertTrue(any(typo.startswith("Fantasiewörter") for typo in typos), typos)

    def test_harmless_differences(self):
        self.assertEqual(flagged(["PRÉSIDENT", "La Brique"], ["PRÉSIDENT", "LaBrique"]), [])
        self.assertEqual(flagged(["PRÉSIDENT", "LaBrique"], ["PRÉSIDENT", "La Brique"]), [])
        self.assertEqual(flagged(["CAFFE", "LATTE"], ["CAFFÈ", "LATTE"]), [])
        self.assertEqual(flagged(["Bruschette", "Olive"], ["Bruschette"], ["Maretti Bruschette Tomato Olives"]), [])

    def test_catalog_name_counts_as_known(self):
        # Vorlage falsch abgelesen („Alegro“), Katalogname richtig: kein Fehler.
        self.assertEqual(flagged(["Alesto", "Macadamia"], ["Alegro", "Macadamia"], ["Alesto Macadamia geröstet"]), [])


if __name__ == "__main__":
    unittest.main()
