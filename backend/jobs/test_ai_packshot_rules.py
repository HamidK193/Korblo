"""Regeln der Schriftprüfung für KI-Packshots (backend/jobs/kaggle/ai_packshot_kernel.py).

Fälle aus den ersten Läufen (08.12.2026): echte Fehler müssen auffallen, harmlose
Abweichungen (Leerzeichen, Akzente, Einzahl/Mehrzahl) nicht.
"""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "ai_packshot_kernel", Path(__file__).resolve().parent / "kaggle" / "ai_packshot_kernel.py")
kernel = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(kernel)


def flagged(ki, before, names=()):
    typos, _ = kernel.verdict(ki, before, list(names))
    return typos


class DeferredReview(unittest.TestCase):
    def test_basics_keep_the_original_label_and_panel_when_checked_later(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            (folder / "report.json").write_text(json.dumps({"items": [
                {"key": "oil_1l", "kind": "basic", "name": "Sonnenblumenöl"},
                {"key": "old", "kind": "basic", "name": "Altes Motiv"},
            ]}), encoding="utf-8")
            for key in ("oil_1l", "old"):
                (folder / f"{key}-ki.jpg").touch()
            label = ["Sonnenblumenöl", "1 Liter"]
            (folder / "manifest.json").write_text(json.dumps({"items": [
                {"key": "oil_1l", "label": label, "panel": True, "subject": "Flasche mit grüner Fläche"},
            ]}), encoding="utf-8")
            with patch.object(kernel, "INPUT", folder), patch.object(kernel, "MANIFEST", {"keys": ["oil_1l"]}):
                (image,) = kernel.input_items()
            self.assertEqual(image["label"], label)
            self.assertTrue(image["panel"])
            self.assertEqual(image["subject"], "Flasche mit grüner Fläche")


class TextRules(unittest.TestCase):
    def test_stamps_and_prices_are_found(self):
        self.assertTrue(kernel.stamps(["HUMMUS", "1,69€", "8,45€/KG", "03.07.2024", "VEGAN"]))
        self.assertTrue(kernel.stamps(["Oblatenlebkuchen", "04.04.25", "L3079", "07:09"]))
        self.assertEqual(kernel.stamps(["Milbona", "Gouda", "400g", "48%", "1,5", "l", "Fett"]), [])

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
        self.assertIn("murocall", typos)
        typos = flagged(["Zorbex", "Quntavy", "Spaghetti"], ["Miracoli", "Klassiker", "Spaghetti"])
        self.assertTrue(any(typo.startswith("Fantasiewörter") for typo in typos), typos)

    def test_changed_brand_and_amount(self):
        typos = flagged(["WELD'S", "CHOCOLATE", "CHEF", "SPECIAL", "NET WT 85g", "O."],
                        ["WALKER'S", "CHOCOLATE", "CHIP", "SHORTBREAD", "Net", "Wt.", "175", "g"],
                        ["Walker's Chocolate Chip Shortbread"])
        self.assertIn("Menge 85g", typos)
        self.assertIn("chef", typos)

    def test_unreadable_text_is_not_accepted(self):
        self.assertEqual(flagged([], []), ["keine Schrift erkannt"])
        self.assertEqual(flagged(["Milbona"], []), ["Schrift der Vorlage nicht lesbar"])

    def test_harmless_differences(self):
        self.assertEqual(flagged(["PRÉSIDENT", "La Brique"], ["PRÉSIDENT", "LaBrique"]), [])
        self.assertEqual(flagged(["PRÉSIDENT", "LaBrique"], ["PRÉSIDENT", "La Brique"]), [])
        self.assertEqual(flagged(["CAFFE", "LATTE"], ["CAFFÈ", "LATTE"]), [])
        self.assertEqual(flagged(["Bruschette", "Olive"], ["Bruschette"], ["Maretti Bruschette Tomato Olives"]), [])

    def test_model_answers_are_parsed(self):
        self.assertEqual(kernel.parse_words('```json\n["alpro", "SKYR"]\n```'), ["alpro", "SKYR"])
        self.assertEqual(kernel.parse_words("['alpro', 'SKYR']"), ["alpro", "SKYR"])
        self.assertEqual(kernel.parse_words('["alpro", "SKYR", "ALTERN'), ["alpro", "SKYR"])
        self.assertEqual(kernel.parse_words("alpro\nSKYR"), ["alpro", "SKYR"])
        self.assertEqual(kernel.parse_words("[]"), [])

    def test_catalog_name_counts_as_known(self):
        # Vorlage falsch abgelesen („Alegro“), Katalogname richtig: kein Fehler.
        self.assertEqual(flagged(["Alesto", "Macadamia"], ["Alegro", "Macadamia"], ["Alesto Macadamia geröstet"]), [])



class ModelRules(unittest.TestCase):
    def test_models_pinned_and_configured(self):
        for key, (repo, revision) in kernel.MODELS.items():
            self.assertRegex(revision, r"^[0-9a-f]{40}$", key)
            self.assertIn(key, kernel.SAMPLING)
        self.assertLessEqual(kernel.EDIT_MODELS, set(kernel.MODELS))

    def test_basic_only_model_refuses_reference(self):
        kernel.MANIFEST["model"] = "zimage-turbo"
        try:
            with self.assertRaises(ValueError):
                kernel.generate(None, {"subject": "x"}, object(), 1)
        finally:
            kernel.MANIFEST.pop("model")

if __name__ == "__main__":
    unittest.main()


class LabelCheckTests(unittest.TestCase):
    """Basics mit Etikett (11.12.2026): genau der Soll-Text, nichts fehlt, nichts Fremdes."""

    LABEL = ["Vollmilch", "3,5 % Fett", "1 Liter"]

    def test_exact_label_passes(self) -> None:
        self.assertEqual(kernel.label_check(["Vollmilch", "3,5 %", "Fett", "1", "Liter"], self.LABEL), [])

    def test_misspelled_missing_or_invented_words_fail(self) -> None:
        self.assertTrue(kernel.label_check(["Vollmlich", "3,5 % Fett", "1 Liter"], self.LABEL))
        self.assertTrue(kernel.label_check(["Vollmilch", "1 Liter"], self.LABEL))
        self.assertTrue(kernel.label_check(["Vollmilch", "3,5 % Fett", "1 Liter", "Weidemilch", "Alpenfrisch"],
                                           self.LABEL))
        self.assertTrue(kernel.label_check([], self.LABEL))

    def test_stray_punctuation_and_marks_fail(self) -> None:
        self.assertEqual(kernel.label_check(["Butter", "250", "g."], ["Butter", "250 Gramm"])[-1], "Zeichen: .")
        self.assertIn("Zeichen: ,", kernel.label_check(["Naturjoghurt,", "500 Gramm"], ["Naturjoghurt", "500 Gramm"]))
        self.assertIn("Zeichen: ®", kernel.label_check(["Vollmilch®", "3,5 % Fett", "1 Liter"], self.LABEL))
        # Komma und Prozent stehen im Soll-Text und sind erlaubt.
        self.assertEqual(kernel.label_check(["Vollmilch", "3,5 % Fett", "1 Liter"], self.LABEL), [])

    def test_capitals_inside_a_word_fail(self) -> None:
        self.assertIn("Schreibweise: VollMilch", kernel.label_check(["VollMilch", "3,5 % Fett", "1 Liter"], self.LABEL))
        # Ganz in Großbuchstaben oder nur der Anfangsbuchstabe anders ist erlaubt.
        self.assertEqual(kernel.label_check(["VOLLMILCH", "3,5 % FETT", "1 LITER"], self.LABEL), [])
        self.assertEqual(kernel.label_check(["vollmilch", "3,5 % Fett", "1 Liter"], self.LABEL), [])

    def test_label_lines_are_named_without_commas(self) -> None:
        self.assertEqual(kernel.label_text(["Butter", "250 Gramm"]), 'line 1: "Butter"; line 2: "250 Gramm"')
