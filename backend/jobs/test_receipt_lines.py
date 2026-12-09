import json
import re
import unittest
from datetime import date
from decimal import Decimal
from pathlib import Path

import receipt_lines
from receipt_lines import fold, line_key, parse_lines

MIGRATION = Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "20261209190000_receipts.sql"

TODAY = date(2026, 12, 9)

LIDL = """
Lidl
Lidl Vertriebs GmbH & Co. KG
Musterstraße 12
70173 Stuttgart
EUR
Milbona Joghurt Natur 0,39 A
Bananen 1,13 A
0,756 kg x 1,49 EUR/kg
Saskia Mineralw.still 1,5L 0,19 A
Pfandartikel 0,25 EUR 0,25 B *
Butter 2 x 1,79 3,58 A
Lidl Plus Rabatt -0,30 A
H-Milch 3,5% 1L 0,99 A
zu zahlen 6,28
Bar 10,00
Rückgeld 3,72
MwSt-% MwSt + Netto = Brutto
A 7% 0,38 5,47 5,85
09.12.26 18:23 4711/03 1234/56
Vielen Dank für Ihren Einkauf
""".strip().splitlines()

ALDI = """
ALDI SÜD
ALDI GmbH & Co. KG
Hauptstr. 5
80331 München
2 x 0,89
Zitronen 1,78 A
Bio Vollmilch 3,8% 1,15 A
Mineralwasser
6 x 0,19 1,14 A
Pfand 1,50 B
Gouda jung Scheiben 400g 2,49 A
Storno Gouda jung Scheiben 400g -2,49 A
Summe 4,07
Kartenzahlung 4,07
Datum: 08.12.2026 Uhrzeit: 17:02
""".strip().splitlines()

REWE = """
REWE
REWE Markt GmbH
Domstr. 20
50668 Köln
UID Nr.: DE812706034
EUR
JA! H-MILCH 3,5% 0,99 B
BANANE 1,25 B
0,834 kg x 1,49 EUR/kg
PFAND 0,25 EURO 0,25 A *
COCA COLA 1,0L 1,39 B
LEERGUT -0,75 A
CHAMPIGNONS WEISS 1,98 B
2 Stk x 0,99
--------------------------------------
SUMME EUR 4,86
Geg. BAR EUR 10,00
Rückgeld BAR EUR 5,14
Steuer % Netto Steuer Brutto
B= 7,0% 3,93 0,28 4,21
Datum: 07.12.2026
""".strip().splitlines()

EDEKA = """
EDEKA Müller
Bahnhofstr. 3
79098 Freiburg
Tel. 0761 123456
2 x 1,19
Milka Alpenmilch 100g 2,38 B
Bio Vollmilch 3,8% 1,49 B
Rabatt 10% -0,15 B
Gouda jung Scheiben 2,29 B
Bananen 0,512 kg x 1,99 EUR/kg 1,02 B
Pfand 0,25 A
SUMME 7,18
EC-Cash 7,18
06.12.2026 12:44 Bon 0815 Kasse 2
""".strip().splitlines()


def by_name(result):
    return {item["name"]: item for item in result["items"]}


class FoldTests(unittest.TestCase):
    def test_umlauts_and_spellings_meet(self) -> None:
        self.assertEqual(fold("KÄSE"), "kase")
        self.assertEqual(fold("Kaese"), "kase")
        self.assertEqual(fold("Müller Milchreis"), "muller milchreis")
        self.assertEqual(fold("Hähnchenbrust-Filet"), "hahnchenbrust filet")
        self.assertEqual(fold("Weißwurst"), "weisswurst")
        self.assertEqual(fold("JA! H-MILCH 3,5%"), "ja h milch 35")
        self.assertEqual(fold(None), "")

    def test_line_key_strips_size_and_expands_abbreviations(self) -> None:
        key, size = line_key("SASKIA STILL 1,5L")
        self.assertEqual(key, "saskia still")
        self.assertEqual((size["unit"], size["total"]), ("ml", Decimal("1500")))
        key, size = line_key("Saskia Mineralw.still 6x1,5L")
        self.assertEqual(key, "saskia mineralwasser still")
        self.assertEqual(size["total"], Decimal("9000"))
        key, size = line_key("JA! H-MILCH 3,5%")
        self.assertEqual((key, size), ("ja h milch 35", None))
        key, size = line_key("Gouda jung Schb. 400 gr")
        self.assertEqual((key, size["total"], size["unit"]), ("gouda jung scheiben", Decimal("400"), "g"))
        key, size = line_key("Bio Eier 10er")
        self.assertEqual((key, size["unit"], size["total"]), ("bio eier", "each", Decimal("10")))


class LidlTests(unittest.TestCase):
    def setUp(self) -> None:
        self.result = parse_lines(LIDL, TODAY)
        self.items = by_name(self.result)

    def test_header_date_and_items(self) -> None:
        self.assertEqual(self.result["retailer_key"], "lidl")
        self.assertEqual(self.result["purchased_on"], date(2026, 12, 9))
        self.assertEqual(list(self.items), ["Milbona Joghurt Natur", "Bananen", "Saskia Mineralw.still 1,5L",
                                            "Butter", "H-Milch 3,5% 1L"])
        self.assertEqual([item["position"] for item in self.result["items"]], [1, 2, 3, 4, 5])

    def test_weight_line_after_item(self) -> None:
        bananas = self.items["Bananen"]
        self.assertTrue(bananas["is_weighed"])
        self.assertEqual((bananas["quantity"], bananas["unit_price"], bananas["total"]),
                         (Decimal("0.756"), Decimal("1.49"), Decimal("1.13")))

    def test_inline_quantity_and_negative_discount(self) -> None:
        butter = self.items["Butter"]
        self.assertEqual((butter["quantity"], butter["unit_price"], butter["total"]),
                         (Decimal("2"), Decimal("1.79"), Decimal("3.58")))
        self.assertEqual((butter["discount"], butter["discount_text"]), (Decimal("0.30"), "Lidl Plus Rabatt"))

    def test_deposit_total_payment_and_tax_lines_skipped(self) -> None:
        reasons = {row["line_text"]: row["reason"] for row in self.result["skipped"]}
        self.assertEqual(reasons["Pfandartikel 0,25 EUR 0,25 B *"], "deposit")
        self.assertEqual(reasons["zu zahlen 6,28"], "total")
        self.assertEqual(reasons["Bar 10,00"], "after_total")
        self.assertEqual(reasons["Musterstraße 12"], "address")
        self.assertEqual(reasons["70173 Stuttgart"], "address")
        self.assertEqual(reasons["EUR"], "meta")
        self.assertNotIn("0,756 kg x 1,49 EUR/kg", reasons)


class AldiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.result = parse_lines(ALDI, TODAY)
        self.items = by_name(self.result)

    def test_retailer_and_date(self) -> None:
        self.assertEqual(self.result["retailer_key"], "aldi_sued")
        self.assertEqual(self.result["purchased_on"], date(2026, 12, 8))

    def test_quantity_line_before_item(self) -> None:
        lemons = self.items["Zitronen"]
        self.assertEqual((lemons["quantity"], lemons["unit_price"]), (Decimal("2"), Decimal("0.89")))

    def test_name_line_with_quantity_total_line(self) -> None:
        water = self.items["Mineralwasser"]
        self.assertEqual((water["quantity"], water["unit_price"], water["total"]),
                         (Decimal("6"), Decimal("0.19"), Decimal("1.14")))

    def test_storno_removes_item(self) -> None:
        self.assertNotIn("Gouda jung Scheiben 400g", self.items)
        self.assertEqual(list(self.items), ["Zitronen", "Bio Vollmilch 3,8%", "Mineralwasser"])
        self.assertIn({"line_text": "Storno Gouda jung Scheiben 400g -2,49 A", "reason": "storno"},
                      self.result["skipped"])
        self.assertNotIn("2 x 0,89", [row["line_text"] for row in self.result["skipped"]])


class ReweTests(unittest.TestCase):
    def setUp(self) -> None:
        self.result = parse_lines(REWE, TODAY)
        self.items = by_name(self.result)

    def test_items(self) -> None:
        self.assertEqual(self.result["retailer_key"], "rewe")
        self.assertEqual(self.result["purchased_on"], date(2026, 12, 7))
        self.assertEqual(list(self.items), ["JA! H-MILCH 3,5%", "BANANE", "COCA COLA 1,0L", "CHAMPIGNONS WEISS"])

    def test_quantity_line_after_item_and_leergut_not_a_discount(self) -> None:
        mushrooms = self.items["CHAMPIGNONS WEISS"]
        self.assertEqual((mushrooms["quantity"], mushrooms["unit_price"]), (Decimal("2"), Decimal("0.99")))
        self.assertEqual(self.items["COCA COLA 1,0L"]["discount"], Decimal(0))
        self.assertTrue(self.items["BANANE"]["is_weighed"])

    def test_meta_lines(self) -> None:
        reasons = {row["line_text"]: row["reason"] for row in self.result["skipped"]}
        self.assertEqual(reasons["UID Nr.: DE812706034"], "meta")
        self.assertEqual(reasons["Domstr. 20"], "address")
        self.assertEqual(reasons["LEERGUT -0,75 A"], "deposit")
        self.assertEqual(reasons["REWE Markt GmbH"], "header")
        self.assertEqual(reasons["B= 7,0% 3,93 0,28 4,21"], "after_total")


class EdekaTests(unittest.TestCase):
    def setUp(self) -> None:
        self.result = parse_lines(EDEKA, TODAY)
        self.items = by_name(self.result)

    def test_items(self) -> None:
        self.assertEqual(self.result["retailer_key"], "edeka")
        self.assertEqual(self.result["purchased_on"], date(2026, 12, 6))
        self.assertEqual(list(self.items), ["Milka Alpenmilch 100g", "Bio Vollmilch 3,8%", "Gouda jung Scheiben",
                                            "Bananen"])

    def test_quantity_before_discount_after_and_inline_weight(self) -> None:
        self.assertEqual(self.items["Milka Alpenmilch 100g"]["quantity"], Decimal("2"))
        milk = self.items["Bio Vollmilch 3,8%"]
        self.assertEqual((milk["discount"], milk["discount_text"]), (Decimal("0.15"), "Rabatt 10%"))
        bananas = self.items["Bananen"]
        self.assertEqual((bananas["is_weighed"], bananas["quantity"], bananas["unit_price"]),
                         (True, Decimal("0.512"), Decimal("1.99")))

    def test_phone_is_meta(self) -> None:
        reasons = {row["line_text"]: row["reason"] for row in self.result["skipped"]}
        self.assertEqual(reasons["Tel. 0761 123456"], "meta")


class EdgeCaseTests(unittest.TestCase):
    def test_split_columns_name_then_price_line(self) -> None:
        result = parse_lines(["Gurke", "0,69 A"], TODAY)
        self.assertEqual([(item["name"], item["total"]) for item in result["items"]], [("Gurke", Decimal("0.69"))])
        self.assertEqual(result["skipped"], [])

    def test_discount_larger_than_item_and_without_item(self) -> None:
        result = parse_lines(["Rabatt -0,50", "Apfel 0,40 A", "Rabatt -0,50"], TODAY)
        self.assertEqual([row["reason"] for row in result["skipped"]], ["discount_unmatched", "discount_unmatched"])
        self.assertEqual(result["items"][0]["discount"], Decimal(0))

    def test_trailing_minus_is_negative(self) -> None:
        result = parse_lines(["Kaffee 4,99 A", "Preisvorteil 1,00-"], TODAY)
        self.assertEqual(result["items"][0]["discount"], Decimal("1.00"))

    def test_future_or_invalid_dates_ignored(self) -> None:
        self.assertIsNone(parse_lines(["31.02.2026"], TODAY)["purchased_on"])
        self.assertIsNone(parse_lines(["10.12.2026"], TODAY)["purchased_on"])
        self.assertEqual(parse_lines(["1.12.26"], TODAY)["purchased_on"], date(2026, 12, 1))

    def test_generic_aldi_upgraded_by_later_line(self) -> None:
        self.assertEqual(parse_lines(["ALDI", "ALDI SUED GmbH"], TODAY)["retailer_key"], "aldi_sued")
        self.assertEqual(parse_lines(["ALDI"], TODAY)["retailer_key"], "aldi")

    def test_numbers_only_and_out_of_range(self) -> None:
        result = parse_lines(["12 345 1,99", "Fernseher 499,00 A"], TODAY)
        self.assertEqual(result["items"], [])
        self.assertEqual([row["reason"] for row in result["skipped"]], ["no_name", "price_out_of_range"])

    def test_inline_quantity_must_add_up(self) -> None:
        item = parse_lines(["Joghurt 3 x 0,49 0,98 A"], TODAY)["items"][0]
        self.assertEqual((item["name"], item["quantity"], item["unit_price"]), ("Joghurt", Decimal(1), Decimal("0.98")))

    def test_tax_table_without_decimals_before_total(self) -> None:
        result = parse_lines(["Brot 1,99 A", "A 7% 0,13 1,86 1,99", "Summe 1,99"], TODAY)
        self.assertEqual(len(result["items"]), 1)
        self.assertEqual(result["skipped"][0], {"line_text": "A 7% 0,13 1,86 1,99", "reason": "meta"})

    def test_product_names_starting_like_meta_words_stay(self) -> None:
        result = parse_lines(["Bonduelle Mais 0,89 A", "Barilla Spaghetti 1,49 A", "Ecco Tee 1,00 A"], TODAY)
        self.assertEqual(len(result["items"]), 3)


def sql_text_constants(sql: str) -> dict[str, str]:
    """Wertet „name constant text := 'a' || name || 'b';“ aus der Migration aus."""
    values: dict[str, str] = {}
    for name, expression in re.findall(r"(\w+) constant text :=\s*(.*?);", sql, re.S):
        parts = []
        for token in re.findall(r"'(?:[^']|'')*'|\w+", expression):
            parts.append(token[1:-1].replace("''", "'") if token.startswith("'") else values[token])
        values[name] = "".join(parts)
    return values


def as_python(pattern: str) -> str:
    return pattern.replace("\\m", "\\b").replace("\\M", "\\b")


NETTO_CASES = Path(__file__).resolve().parents[2] / "data" / "fixtures" / "receipt-netto-cases.json"


class NettoTests(unittest.TestCase):
    """Netto hat zwei Firmen (docs/KETTEN.md). Der Server nennt die Firma nur bei eindeutigem Kopf, „Netto“ allein
    bleibt offen; dann fragen die Apps „Welcher Netto?“ (data/fixtures/receipt-netto-cases.json)."""

    def test_each_company_from_its_header(self) -> None:
        self.assertEqual(parse_lines(["Netto Marken-Discount", "Butter 1,79 A"], TODAY)["retailer_key"], "netto_md")
        self.assertEqual(parse_lines(["NETTO MD Filiale 4711"], TODAY)["retailer_key"], "netto_md")
        self.assertEqual(parse_lines(["NETTO ApS & Co. KG", "Quark 0,99 A"], TODAY)["retailer_key"], "netto_dansk")
        self.assertEqual(parse_lines(["Netto Stavenhagen"], TODAY)["retailer_key"], "netto_dansk")

    def test_bare_netto_stays_unassigned(self) -> None:
        result = parse_lines(["NETTO", "Musterweg 1", "12345 Musterstadt", "Milch 1,19 A", "SUMME 1,19"], TODAY)
        self.assertIsNone(result["retailer_key"])
        self.assertEqual([item["name"] for item in result["items"]], ["Milch"])
        # Der Ort allein entscheidet nicht: in Stavenhagen gibt es auch Netto Marken-Discount.
        self.assertIsNone(parse_lines(["Netto", "Malchiner Str. 1", "17153 Stavenhagen"], TODAY)["retailer_key"])

    def test_shared_cases(self) -> None:
        cases = json.loads(NETTO_CASES.read_text(encoding="utf-8"))["cases"]
        self.assertGreater(len(cases), 10)
        for case in cases:
            with self.subTest(case["name"]):
                self.assertEqual(parse_lines(case["lines"], TODAY)["retailer_key"], case["server"])


class SqlParityTests(unittest.TestCase):
    """Die SQL-Regeln (Migration) und die Python-Referenz müssen dieselben Muster und Tabellen haben."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.sql = MIGRATION.read_text(encoding="utf-8")
        cls.constants = sql_text_constants(cls.sql)
        lines = LIDL + ALDI + REWE + EDEKA + [
            "Gurke", "0,69 A", "Rabatt -0,50", "Preisvorteil 1,00-", "31.02.2026", "1.12.26", "ALDI SUED GmbH",
            "12 345 1,99", "Fernseher 499,00 A", "Joghurt 3 x 0,49 0,98 A", "Butter", "0,756kg * 1,49€/kg",
            "Eier 10 Stk x 0,25 2,50 A", "A 7% 0,13 1,86 1,99", "Netto Marken-Discount", "dm-drogerie markt",
        ]
        cls.corpus = sorted({value for line in lines for value in (line, fold(line), line.rsplit(" ", 2)[0])})

    def test_line_patterns_match_like_python(self) -> None:
        pairs = {
            "re_item": receipt_lines.ITEM_RE, "re_price_only": receipt_lines.PRICE_ONLY_RE,
            "re_qty": receipt_lines.QTY_RE, "re_weight": receipt_lines.WEIGHT_RE,
            "re_inline_qty": receipt_lines.INLINE_QTY_RE, "re_inline_weight": receipt_lines.INLINE_WEIGHT_RE,
            "re_tax_table": receipt_lines.TAX_TABLE_RE, "re_date": receipt_lines.DATE_RE,
            "re_total": receipt_lines.TOTAL_RE, "re_deposit": receipt_lines.DEPOSIT_RE,
            "re_storno": receipt_lines.STORNO_RE, "re_discount": receipt_lines.DISCOUNT_RE,
            "re_meta": receipt_lines.META_RE, "re_address": receipt_lines.ADDRESS_RE,
        }
        hits = 0
        for name, python in pairs.items():
            sql = re.compile(as_python(self.constants[name]), python.flags & re.I)
            for value in self.corpus:
                expected, actual = python.search(value), sql.search(value)
                self.assertEqual(expected and expected.groups(), actual and actual.groups(), f"{name}: {value!r}")
                hits += bool(actual)
        self.assertGreater(hits, 50)

    def test_size_pattern_matches_python(self) -> None:
        sql = re.search(r"c_size constant text :=\s*'([^']*)'", self.sql)[1]
        pattern = re.compile(as_python(sql))
        for value in ("saskia still 1,5l", "6x1,5l wasser", "gouda 400 gr", "eier 10er", "milch 3,5%", "2 x 250 g"):
            expected = [m.groups() for m in receipt_lines.SIZE_RE.finditer(value)]
            self.assertEqual([m.groups()[1:] for m in pattern.finditer(value)], expected, value)

    def test_abbreviations_retailers_and_fold_tables_match(self) -> None:
        values = re.search(r"left join \(values(.*?)\) as a\(abbr, full_word\)", self.sql, re.S)[1]
        self.assertEqual(dict(re.findall(r"\('(\w+)', '(\w*)'\)", values)), receipt_lines.ABBREVIATIONS)
        sql_retailers = re.findall(r"when p_folded ~ '([^']+)' then '(\w+)'", self.sql)
        self.assertEqual([key for _, key in sql_retailers], [key for key, _ in receipt_lines.RETAILERS])
        for (pattern, key), (_, python) in zip(sql_retailers, receipt_lines.RETAILERS):
            self.assertEqual(as_python(pattern), python.pattern, key)
        source, target = re.search(r"'(äöü\S*)',\s*'(\S+)'\)", self.sql).groups()
        self.assertEqual(len(source), len(target))
        python_table = dict(zip("äöüàáâãåçèéêëìíîïñòóôõùúûýÿ", "aouaaaaaceeeeiiiinoooouuuyy"))
        self.assertEqual({a: b for a, b in zip(source, target) if a.islower()}, python_table)


if __name__ == "__main__":
    unittest.main()
