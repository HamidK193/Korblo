"""Echte Schrift auf KI-Packungen der Basics einsetzen (12.12.2026).

Die Blindbewertung des Pilots ergab: Das Bildmodell schreibt fast immer Fehler (winzige ®, „VollMilch“,
„Fettet“). Deshalb malt es nur die Packung samt Bildmotiv und lässt die Textfläche in Chroma-Grün leer
(PANEL_PROMPT im Kernel, Motive in PANEL_SUBJECTS). Dieses Skript
1. findet die grüne Fläche und ihre vier Ränder,
2. setzt ein Etikett mit der echten Schrift (Name, Zusatz, Menge mit ℮) in einer freien Schrift (OFL),
3. verzerrt es über ein Coons-Netz aus den vier Rändern (Perspektive und Wölbung, bei Bechern und Dosen
   mit zylindrischer Verkürzung),
4. übernimmt Licht, Glanz und Falten aus der grünen Fläche und entfernt grüne Säume,
5. stellt das Produkt auf reines Weiß frei (rembg) und legt einen weichen Kontaktschatten darunter.

    python label_overlay.py EINGABE.jpg AUSGABE.jpg TYP [--px 1024] [--keep-bg]

Lose Ware ohne Etikett (Typ nicht in LABELS) wird nur auf 1024 px gebracht und freigestellt.
"""

from __future__ import annotations

import argparse
import hashlib
import math
from functools import lru_cache
from itertools import combinations
from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage
from scipy.interpolate import griddata
from skimage import measure
from skimage.transform import ProjectiveTransform

FONTS = Path(__file__).parent / "fonts"
SANS = FONTS / "Montserrat[wght].ttf"

# Etikett je Basic: Text wie im Laden, keine Marke und keine Werbeaussage, die nicht für jedes Produkt stimmt.
# form: "flach" (Karton, Folie, Deckel, Beutel) oder "zylinder" (Becher, Dose, Flasche).
LABELS = {
    "milk_35": {"name": "Vollmilch", "sub": "3,5 % Fett", "menge": "1 l", "form": "flach",
                "bg": "#ffffff", "fg": "#123c8c", "accent": "#123c8c", "accent_fg": "#ffffff"},
    "butter_250": {"name": "Butter", "sub": None, "menge": "250 g", "form": "flach",
                   "bg": "#173f97", "fg": "#ffffff", "accent": "#d9b453", "accent_fg": "#173f97"},
    "eggs_10": {"name": "Frische Eier", "sub": "Bodenhaltung", "menge": "10 Stück", "form": "flach", "aufkleber": True,
                "info": "Güteklasse A · Erzeugercode und Mindesthaltbarkeit siehe Ei",
                "e_mark": False, "bg": "#f7ecd6", "fg": "#4a2a14", "accent": "#c8461b", "accent_fg": "#ffffff"},
    "yogurt_500": {"name": "Naturjoghurt", "sub": "3,5 % Fett", "menge": "500 g", "form": "zylinder",
                   "bg": "#ffffff", "fg": "#0f2f78", "accent": "#1f55c4", "accent_fg": "#ffffff"},
    "quark_500": {"name": "Magerquark", "sub": "Magerstufe", "menge": "500 g", "form": "flach",
                  "bg": "#e3f1fb", "fg": "#0d2f6e", "accent": "#0d2f6e", "accent_fg": "#ffffff"},
    "flour_1kg": {"name": "Weizenmehl", "sub": "Type 405", "menge": "1 kg", "form": "flach",
                  "bg": "#fffaf0", "fg": "#7a1f12", "accent": "#f0bd2c", "accent_fg": "#4b1a0c"},
    "canned_tomatoes_400": {"name": "Tomaten", "sub": "gehackt", "menge": "400 g", "form": "zylinder",
                            "bg": "#b3121b", "fg": "#ffffff", "accent": "#ffffff", "accent_fg": "#b3121b"},
    "cheese_slices_400": {"name": "Gouda", "sub": "in Scheiben", "menge": "400 g", "form": "flach", "bg": "#f5c842", "fg": "#5a2608", "accent": "#d9601a", "accent_fg": "#ffffff"},
    "cream_200": {"name": "Sahne", "sub": "30 % Fett", "menge": "200 g", "form": "zylinder", "bg": "#1b3f99", "fg": "#ffffff", "accent": "#ffffff", "accent_fg": "#1b3f99"},
    "milk_15": {"name": "Fettarme Milch", "sub": "1,5 % Fett", "menge": "1 l", "form": "flach", "bg": "#d4ebf8", "fg": "#0f3b7d", "accent": "#2f8fd6", "accent_fg": "#ffffff"},
    "oil_1l": {"name": "Sonnenblumenöl", "sub": None, "menge": "1 l", "form": "zylinder", "bg": "#bfe1f6", "fg": "#123f7a", "accent": "#f5b800", "accent_fg": "#123f7a"},
    "pasta_500": {"name": "Spaghetti", "sub": None, "menge": "500 g", "form": "flach", "bg": "#16245a", "fg": "#ffffff", "accent": "#e3b23c", "accent_fg": "#16245a"},
    "toast_500": {"name": "Toastbrot", "sub": None, "menge": "500 g", "form": "flach", "bg": "#ffd23f", "fg": "#a8101a", "accent": "#c4161c", "accent_fg": "#ffffff"},
    "apple_juice_1l": {"name": "Apfelsaft", "sub": "klar", "menge": "1 l", "form": "flach", "bg": "#f6c445", "fg": "#7a1f0e", "accent": "#c3172e", "accent_fg": "#ffffff"},
    "cat_food_400": {"name": "Katzenfutter", "sub": "mit Huhn", "menge": "400 g", "form": "zylinder", "bg": "#7a4fa3", "fg": "#ffffff", "accent": "#ffffff", "accent_fg": "#5b2f86"},
    "cat_litter_10l": {"name": "Katzenstreu", "sub": "klumpend", "menge": "10 l", "form": "flach", "bg": "#a9d8f2", "fg": "#0e3a73", "accent": "#0e3a73", "accent_fg": "#ffffff"},
    "cheese_block_400": {"name": "Gouda", "sub": "am Stück", "menge": "400 g", "form": "flach", "bg": "#f4c63d", "fg": "#5a2a0a", "accent": "#b5121b", "accent_fg": "#ffffff"},
    "chicken_breast_400": {"name": "Hähnchen", "sub": "Brustfilet", "menge": "400 g", "form": "flach", "aufkleber": True, "bg": "#ffffff", "fg": "#a3161d", "accent": "#e8741c", "accent_fg": "#ffffff", "info": "Klasse A · gekühlt bei max. +4 °C"},
    "cornflakes_500": {"name": "Cornflakes", "sub": None, "menge": "500 g", "form": "flach", "bg": "#ffcc00", "fg": "#12307a", "accent": "#12307a", "accent_fg": "#ffffff"},
    "cream_cheese_200": {"name": "Frischkäse", "sub": "natur", "menge": "200 g", "form": "flach", "bg": "#cfe7f7", "fg": "#0d2f6e", "accent": "#2a7fc9", "accent_fg": "#ffffff"},
    "detergent_20": {"name": "Vollwaschmittel", "sub": "Pulver", "menge": "20 WL", "form": "flach", "bg": "#123c9c", "fg": "#ffffff", "accent": "#ffd200", "accent_fg": "#123c9c", "e_mark": False},
    "dish_soap_500": {"name": "Spülmittel", "sub": "Zitrone", "menge": "500 ml", "form": "zylinder", "bg": "#ffd21f", "fg": "#123a7a", "accent": "#123a7a", "accent_fg": "#ffffff"},
    "dishwasher_tabs_40": {"name": "Spülmaschinen-Tabs", "sub": None, "menge": "40 Tabs", "form": "flach", "bg": "#14235c", "fg": "#ffffff", "accent": "#3fa9f5", "accent_fg": "#14235c", "e_mark": False},
    "dog_food_1kg": {"name": "Hundefutter", "sub": "mit Rind", "menge": "1 kg", "form": "flach", "bg": "#8a2e14", "fg": "#ffffff", "accent": "#f2b632", "accent_fg": "#5a1a08"},
    "fish_sticks_450": {"name": "Fischstäbchen", "sub": None, "menge": "450 g", "form": "flach", "bg": "#0f3a78", "fg": "#ffffff", "accent": "#f5a623", "accent_fg": "#0f3a78"},
    "fries_750": {"name": "Pommes frites", "sub": None, "menge": "750 g", "form": "flach", "bg": "#d7141a", "fg": "#ffffff", "accent": "#ffd200", "accent_fg": "#a00f14"},
    "frozen_pizza_each": {"name": "Pizza Salami", "sub": None, "menge": "350 g", "form": "flach", "bg": "#b3141c", "fg": "#ffffff", "accent": "#ffffff", "accent_fg": "#b3141c", "info": "Tiefgefroren · bei −18 °C lagern"},
    "ham_200": {"name": "Kochschinken", "sub": None, "menge": "200 g", "form": "flach", "bg": "#b01e23", "fg": "#ffffff", "accent": "#f4e3c1", "accent_fg": "#b01e23"},
    "honey_500": {"name": "Honig", "sub": "cremig", "menge": "500 g", "form": "zylinder", "bg": "#fbf0d6", "fg": "#5a2d0c", "accent": "#b8700a", "accent_fg": "#ffffff"},
    "jam_450": {"name": "Konfitüre", "sub": "Erdbeere", "menge": "450 g", "form": "zylinder", "bg": "#fbf3e4", "fg": "#9e1a1f", "accent": "#c8102e", "accent_fg": "#ffffff"},
    "ketchup_500": {"name": "Tomatenketchup", "sub": None, "menge": "500 ml", "form": "zylinder", "bg": "#c8102e", "fg": "#ffffff", "accent": "#ffffff", "accent_fg": "#c8102e"},
    "kitchen_towels_4": {"name": "Haushaltsrolle", "sub": "saugstark", "menge": "4 Rollen", "form": "flach", "bg": "#ffffff", "fg": "#103f84", "accent": "#3a95d8", "accent_fg": "#ffffff", "e_mark": False},
    "lentils_500": {"name": "Tellerlinsen", "sub": None, "menge": "500 g", "form": "flach", "bg": "#f6ead2", "fg": "#5a2e0e", "accent": "#b8561b", "accent_fg": "#ffffff"},
    "margarine_500": {"name": "Margarine", "sub": None, "menge": "500 g", "form": "flach", "bg": "#ffd42a", "fg": "#123a84", "accent": "#123a84", "accent_fg": "#ffffff"},
    "mayonnaise_500": {"name": "Mayonnaise", "sub": None, "menge": "500 ml", "form": "zylinder", "bg": "#ffffff", "fg": "#173c8a", "accent": "#f2b91c", "accent_fg": "#173c8a"},
    "minced_meat_500": {"name": "Hackfleisch", "sub": "vom Rind", "menge": "500 g", "form": "flach", "bg": "#ffffff", "fg": "#a3141c", "accent": "#a3141c", "accent_fg": "#ffffff"},
    "mozzarella_125": {"name": "Mozzarella", "sub": None, "menge": "125 g", "form": "flach", "bg": "#ffffff", "fg": "#123f8a", "accent": "#d22630", "accent_fg": "#ffffff"},
    "muesli_500": {"name": "Müsli", "sub": "Frucht", "menge": "500 g", "form": "flach", "bg": "#f8eedb", "fg": "#8a1c38", "accent": "#a6234a", "accent_fg": "#ffffff"},
    "mustard_250": {"name": "Senf", "sub": "mittelscharf", "menge": "250 ml", "form": "zylinder", "bg": "#183a8c", "fg": "#ffd200", "accent": "#ffd200", "accent_fg": "#183a8c"},
    "nuts_200": {"name": "Studentenfutter", "sub": None, "menge": "200 g", "form": "flach", "bg": "#4a2814", "fg": "#ffffff", "accent": "#e0a93b", "accent_fg": "#4a2814"},
    "oats_500": {"name": "Haferflocken", "sub": "kernig", "menge": "500 g", "form": "flach", "bg": "#f6ecd4", "fg": "#4a2c12", "accent": "#c07a26", "accent_fg": "#ffffff"},
    "orange_juice_1l": {"name": "Orangensaft", "sub": None, "menge": "1 l", "form": "flach", "bg": "#f28a12", "fg": "#13336f", "accent": "#13336f", "accent_fg": "#ffffff"},
    "rice_1kg": {"name": "Langkornreis", "sub": None, "menge": "1 kg", "form": "flach", "bg": "#a8161d", "fg": "#ffffff", "accent": "#f2c14e", "accent_fg": "#a8161d"},
    "salami_200": {"name": "Salami", "sub": "in Scheiben", "menge": "200 g", "form": "flach", "bg": "#f7ecd8", "fg": "#6b1424", "accent": "#6b1424", "accent_fg": "#ffffff"},
    "sausages_400": {"name": "Wiener", "sub": "Würstchen", "menge": "400 g", "form": "flach", "bg": "#b5171e", "fg": "#ffffff", "accent": "#e7b53c", "accent_fg": "#5a0d10"},
    "shampoo_300": {"name": "Shampoo", "sub": "Kamille", "menge": "300 ml", "form": "zylinder", "bg": "#fffaf0", "fg": "#6b4a06", "accent": "#f0b429", "accent_fg": "#4a3204"},
    "shower_gel_250": {"name": "Duschgel", "sub": "Milch & Honig", "menge": "250 ml", "form": "zylinder", "bg": "#fbf1dc", "fg": "#6a3c08", "accent": "#d9961a", "accent_fg": "#3e2205"},
    "sugar_1kg": {"name": "Zucker", "sub": None, "menge": "1 kg", "form": "flach", "bg": "#ffffff", "fg": "#173f9e", "accent": "#173f9e", "accent_fg": "#ffffff"},
    "toilet_paper_10": {"name": "Toilettenpapier", "sub": "extra weich", "menge": "10 Rollen", "form": "flach", "bg": "#ffffff", "fg": "#123f8c", "accent": "#2f7fc4", "accent_fg": "#ffffff", "e_mark": False},
    "toothpaste_75": {"name": "Zahncreme", "sub": None, "menge": "75 ml", "form": "zylinder", "bg": "#ffffff", "fg": "#123a8c", "accent": "#3d8fe0", "accent_fg": "#ffffff"},
    "tuna_195": {"name": "Thunfisch", "sub": "in eigenem Saft", "menge": "195 g", "form": "zylinder", "bg": "#0f3768", "fg": "#ffffff", "accent": "#d6a93a", "accent_fg": "#0f3768"},
    "water_15l": {"name": "Mineralwasser", "sub": "still", "menge": "1,5 l", "form": "zylinder", "bg": "#ffffff", "fg": "#0b3d91", "accent": "#2a7fc0", "accent_fg": "#ffffff"},
    "water_sparkling_15l": {"name": "Mineralwasser", "sub": "spritzig", "menge": "1,5 l", "form": "zylinder", "bg": "#0b3a8c", "fg": "#ffffff", "accent": "#7cc6f2", "accent_fg": "#0b3a8c"},
    "wet_wipes_80": {"name": "Feuchttücher", "sub": "sensitiv", "menge": "80 Stück", "form": "flach", "bg": "#ffffff", "fg": "#123f8a", "accent": "#6cb4e8", "accent_fg": "#123f8a", "e_mark": False},
    "wholegrain_bread_500": {"name": "Vollkornbrot", "sub": None, "menge": "500 g", "form": "flach", "bg": "#5b3418", "fg": "#fbe8c0", "accent": "#e0a63a", "accent_fg": "#3e2210"},
}

# Nebenflächen wie auf echten Eigenmarken (Blindbewertung P6: „leere Vorlage ohne Strichcode, MHD-Feld,
# Kleingedrucktes“). Nur allgemeine, für jedes Produkt der Art wahre Sätze; das Datum druckt der Hersteller.
NONFOOD = {"detergent_20", "dish_soap_500", "dishwasher_tabs_40", "kitchen_towels_4", "toilet_paper_10",
           "wet_wipes_80", "shampoo_300", "shower_gel_250", "toothpaste_75", "cat_litter_10l"}
PETFOOD = {"cat_food_400", "dog_food_1kg"}
FRESH = {"chicken_breast_400", "minced_meat_500"}  # leicht verderblich: Verbrauchsdatum statt MHD
for _key, _spec in LABELS.items():
    if _key in NONFOOD:
        _spec.setdefault("klein", "Hinweise zur Anwendung: siehe Rückseite")
        _spec.setdefault("mhd", None)
    else:
        _spec.setdefault("klein", "Zusammensetzung: siehe Rückseite" if _key in PETFOOD
                         else None if _key == "eggs_10" else "Zutaten und Nährwerte: siehe Rückseite")
        _spec.setdefault("mhd", None if _key == "eggs_10" else
                         "zu verbrauchen bis:" if _key in FRESH else "mindestens haltbar bis:")
    _spec.setdefault("code", f"2{int(hashlib.md5(_key.encode()).hexdigest(), 16) % 10 ** 11:011d}")  # 2…: Ladennummer, keine GTIN

EAN_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"]
EAN_PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"]


def ean13(first12: str) -> tuple[str, str]:
    """EAN-13 mit Prüfziffer und die 95 Module (1 = Strich)."""
    digits = [int(c) for c in first12[:12]]
    check = (10 - sum(d * (3 if i % 2 else 1) for i, d in enumerate(digits)) % 10) % 10
    code = first12[:12] + str(check)
    right = ["".join("1" if bit == "0" else "0" for bit in EAN_L[int(c)]) for c in code[7:]]
    left = [EAN_L[int(c)] if p == "L" else right_code(int(c))[::-1]
            for c, p in zip(code[1:7], EAN_PARITY[int(code[0])])]
    return code, "101" + "".join(left) + "01010" + "".join(right) + "101"


def right_code(digit: int) -> str:
    return "".join("1" if bit == "0" else "0" for bit in EAN_L[digit])


def side_marks(draw: ImageDraw.ImageDraw, marks: list) -> None:
    """Strichcode und MHD-Feld zeichnen (eigene Funktion, damit Werkzeuge sie abschalten können)."""
    for kind, box, data in marks:
        x0, y0, x1, y1 = box
        if kind == "ean":
            code, bits = ean13(data)
            draw.rounded_rectangle(box, radius=(y1 - y0) * 0.06, fill="#ffffff")
            p = (y1 - y0) * 0.08
            m = (x1 - x0 - 2 * p) / 105  # 7 Module für die erste Ziffer, 95 Striche, 3 Rand
            dface = fit("0", 500, m * 7, (y1 - y0) * 0.15)
            dl, dt, dr, db = dface.getbbox("0")
            digit_y = y1 - p - (db - dt)
            bars_bottom = digit_y - (db - dt) * 0.25
            bx = x0 + p + 7 * m
            run = None
            for i, bit in enumerate(bits + "0"):
                if bit == "1" and run is None:
                    run = i
                elif bit != "1" and run is not None:
                    guard = run < 3 or 45 <= run < 50 or run >= 92
                    draw.rectangle((bx + run * m, y0 + p, bx + i * m - 0.3, digit_y + (db - dt) * 0.5 if guard else bars_bottom),
                                   fill="#111111")
                    run = None
            groups = [(code[0], x0 + p + 3 * m), (code[1:7], bx + 24 * m), (code[7:], bx + 71 * m)]
            for text, centre in groups:
                tl, _, tr, _ = dface.getbbox(text)
                draw.text((centre - (tr - tl) / 2 - tl, digit_y - dt), text, font=dface, fill="#111111")
        elif kind == "mhd":
            colour, label = data
            face = fit(label, 600, x1 - x0, (y1 - y0) * 0.3)
            ll, lt, lr, lb = face.getbbox(label)
            draw.text((x0 - ll, y0 - lt), label, font=face, fill=colour)
            top = y0 + (lb - lt) * 1.45
            draw.rounded_rectangle((x0, top, x1, y1), radius=(y1 - top) * 0.18, outline=colour,
                                   width=max(2, int(round((lb - lt) * 0.12))))


@lru_cache(maxsize=64)
def font(size: int, weight: int) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(SANS), max(6, size))
    face.set_variation_by_axes([weight])
    return face


def fit(text: str, weight: int, max_w: float, max_h: float) -> ImageFont.FreeTypeFont:
    """Größte Schrift, deren Text in max_w × max_h passt (Höhe ohne Unterlängen gemessen)."""
    size = int(max_h * 1.4)
    while size > 6:
        face = font(size, weight)
        left, top, right, bottom = face.getbbox(text)
        if right - left <= max_w and bottom - top <= max_h:
            return face
        size = int(size * 0.94)
    return font(6, weight)


def e_mark_draw(draw: ImageDraw.ImageDraw, x: float, y: float, size: float, stroke: float, fill: str) -> None:
    """℮ (geschätzte Füllmenge) selbst zeichnen, so fett wie die Schrift: Bogen wie ein e, Querstrich in
    der Mitte, Öffnung unten rechts (Montserrat hat kein ℮, andere freie Schriften nur ein dünnes)."""
    half = stroke / 2
    box = (x + half, y + half, x + size - half, y + size - half)
    draw.arc(box, start=45, end=360, fill=fill, width=int(round(stroke)))
    mid = y + size / 2
    draw.rectangle((x + half * 0.6, mid - half, x + size - half * 0.6, mid + half), fill=fill)


def shade_colour(hex_colour: str, factor: float) -> tuple[int, int, int]:
    """Farbe heller (factor > 1, Richtung Weiß) oder dunkler (factor < 1)."""
    r, g, b = ImageColor.getrgb(hex_colour)[:3]
    if factor >= 1:
        return tuple(int(round(c + (255 - c) * (factor - 1))) for c in (r, g, b))
    return tuple(int(round(c * factor)) for c in (r, g, b))


def name_lines(name: str, max_w: float, max_h: float, tall: bool) -> tuple[list[str], ImageFont.FreeTypeFont]:
    """Name ein- oder (bei hohen Flächen und mehreren Wörtern) zweizeilig, je nachdem was größer wird."""
    one = fit(name, 800, max_w, max_h)
    best = ([name], one)
    words = name.split(" ")
    if tall and len(words) >= 2:
        cut = min(range(1, len(words)), key=lambda i: abs(len(" ".join(words[:i])) - len(" ".join(words[i:]))))
        lines = [" ".join(words[:cut]), " ".join(words[cut:])]
        longest = max(lines, key=lambda line: one.getbbox(line)[2] - one.getbbox(line)[0])
        two = fit(longest, 800, max_w, max_h * 0.5)
        if two.size > one.size * 1.15:
            best = (lines, two)
    return best


def design(spec: dict, width: int, height: int) -> Image.Image:
    """Etikett in der Größe der Fläche (Pixel), doppelt so groß gerendert gegen Treppen, gestaltet wie eine
    Handelsmarke: leichter Farbverlauf, Name groß (bei hohen Flächen zweizeilig), Zusatz als Pille, unten ein
    Band in der Akzentfarbe (Welle oder Schräge) mit Menge, ℮ und Kleingedrucktem."""
    W, H = width * 2, height * 2
    pad = 0.08 * min(W, H)
    if spec.get("form") == "zylinder":  # zum Rand hin wird die Rundung gestaucht: dort keine Schrift
        pad = max(pad, 0.10 * W)
    menge = spec["menge"]
    e_mark = spec.get("e_mark", True)
    style = sum(map(ord, spec["name"])) % 2  # nicht jedes Etikett gleich: Welle oder Schräge
    band_h = H * (0.24 if H > 0.5 * W else 0.30)
    band_top = H - band_h
    art = Image.new("RGB", (W, H), spec["bg"])
    # direkt auf die Packung gedruckt: Grund genau in Packungsfarbe, sonst zeichnet sich die Fläche ab
    lift, drop = (1.0, 1.0) if spec.get("pack_bg") else (1.07, 0.95)
    top_colour, bottom_colour = np.array(shade_colour(spec["bg"], lift)), np.array(shade_colour(spec["bg"], drop))
    ramp = np.linspace(0, 1, H)[:, None, None]
    art = Image.fromarray(np.broadcast_to(top_colour * (1 - ramp) + bottom_colour * ramp, (H, W, 3)).astype("uint8"))
    if spec.get("leer"):  # zweite Fläche (Butter vorne): nur Grundfarbe, doppelte Schrift wirkt unecht
        art.info["boxes"] = []
        return art
    draw = ImageDraw.Draw(art)
    xs = np.linspace(0, W, 64)
    if style == 0:
        edge = band_top + band_h * 0.14 * np.sin(xs / W * 2 * math.pi * 0.9 + 0.6)
    else:
        edge = band_top + band_h * 0.22 * (xs / W - 0.5)
    light = shade_colour(spec["accent"], 1.35)
    draw.polygon([(0, H)] + [(x, y - band_h * 0.07) for x, y in zip(xs, edge)] + [(W, H)], fill=light)
    draw.polygon([(0, H)] + list(zip(xs, edge)) + [(W, H)], fill=spec["accent"])
    crest = float(edge.max())
    # Menge und ℮ im Band, rechts; Kleingedrucktes links
    room = H - crest
    mface = fit(menge, 700, W * 0.45, min(room * 0.52, W * 0.11))
    ml, mt, mr, mb = mface.getbbox(menge)
    digit_h = mface.getbbox("0")[3] - mface.getbbox("0")[1]
    e_size = digit_h * 1.0  # ℮ so hoch wie die Ziffern, auf der Grundlinie, dünner als die Schrift (Normzeichen)
    e_w = (e_size + mface.size * 0.26) if e_mark else 0
    x = W - pad - (mr - ml) - e_w
    base = crest + (room - (mb - mt)) / 2 - mt
    draw.text((x - ml, base), menge, font=mface, fill=spec["accent_fg"])
    if e_mark:
        zero = mface.getbbox("0")
        e_mark_draw(draw, x + (mr - ml) + mface.size * 0.26, base + zero[3] - e_size, e_size,
                    max(2.0, digit_h * 0.11), spec["accent_fg"])
    boxes = [(x, base + mt, W - pad, base + mb)]
    # Nebenflächen im Band links: Strichcode, daneben das MHD-Feld (nur flache Packungen, Zylinder zeigen
    # vorne keinen Strichcode); jeweils nur, wenn Platz ist
    marks = []
    free_left, free_right = pad, x - pad * 0.8
    if spec.get("form") != "zylinder" and spec.get("code") and W >= 360:
        bar_h = room * 0.74
        bar_w = min(bar_h * 1.9, W * 0.34)
        if bar_w >= W * 0.16 and free_left + bar_w <= free_right:
            bar_top = crest + (room - bar_h) / 2
            marks.append(("ean", (free_left, bar_top, free_left + bar_w, bar_top + bar_h), spec["code"]))
            boxes.append((free_left, bar_top, free_left + bar_w, bar_top + bar_h))
            free_left += bar_w + pad * 0.6
        if spec.get("mhd"):
            mhd_w = min(free_right - free_left, W * 0.26)
            mhd_h = room * 0.56
            if mhd_w >= W * 0.15:
                mhd_top = crest + (room - mhd_h) / 2
                marks.append(("mhd", (free_left, mhd_top, free_left + mhd_w, mhd_top + mhd_h),
                              (spec["accent_fg"], spec["mhd"])))
    side_marks(draw, marks)
    # Kleingedrucktes über dem Band, links (nur wahre, allgemeine Angaben)
    small = [line for line in (spec.get("info"), spec.get("klein")) if line]
    if spec.get("form") == "zylinder":
        small = small[:1]
    small_h = max(H * 0.036, 18.0)
    small_top = float(edge.min()) - band_h * 0.10 - len(small) * small_h * 1.4
    face = fit("H", 500, W, small_h)  # alle Zeilen gleich groß, Höhe der Großbuchstaben (ohne Unterlängen)
    while small and face.size > 6 and max(face.getbbox(line)[2] - face.getbbox(line)[0] for line in small) > W - 2 * pad:
        face = font(int(face.size * 0.94), 500)
    for i, line in enumerate(small):
        sl_, st_, sr_, sb_ = face.getbbox(line)
        sy = small_top + i * small_h * 1.4
        draw.text((pad - sl_, sy - st_), line, font=face, fill=spec["fg"])
        boxes.append((pad, sy, pad + sr_ - sl_, sy + sb_ - st_))
    # Name und Zusatz über dem Band und dem Kleingedruckten
    limit = (small_top - small_h * 0.6 if small else float(edge.min()) - band_h * 0.12) - pad * 0.4
    scale = 1.0
    while True:
        tall = H > 0.85 * W
        lines, face = name_lines(spec["name"], W - 2 * pad, (limit - pad) * (0.55 if spec.get("sub") else 0.8) * scale, tall)
        y = pad
        name_boxes = []
        for line in lines:
            left, top, right, bottom = face.getbbox(line)
            name_boxes.append((pad, y, pad + right - left, y + bottom - top, line, left, top))
            y += (bottom - top) + face.size * 0.12
        lowest = name_boxes[-1][3]
        line_h = name_boxes[0][3] - name_boxes[0][1]
        sub_box = None
        if spec.get("sub"):
            sub = fit(spec["sub"], 700, W * 0.7, min(H * 0.15, line_h * 0.6))
            sl, st, sr, sb = sub.getbbox(spec["sub"])
            px, py = (sb - st) * 0.55, (sb - st) * 0.38
            top_sub = lowest + line_h * 0.35
            sub_box = (pad, top_sub, pad + (sr - sl) + 2 * px, top_sub + (sb - st) + 2 * py)
            lowest = sub_box[3]
        if lowest <= limit or scale < 0.45:
            break
        scale *= 0.92
    shift = max(0.0, (limit - lowest) * 0.4)  # Block etwas über die Mitte statt oben kleben (keine leere Fläche)
    name_boxes = [(x0, y0 + shift, x1, y1 + shift, line, left, top) for x0, y0, x1, y1, line, left, top in name_boxes]
    if sub_box:
        sub_box = (sub_box[0], sub_box[1] + shift, sub_box[2], sub_box[3] + shift)
    for x0, y0, x1, y1, line, left, top in name_boxes:
        draw.text((x0 - left, y0 - top), line, font=face, fill=spec["fg"])
        boxes.insert(0, (x0, y0, x1, y1))
    if sub_box:
        draw.rounded_rectangle(sub_box, radius=(sub_box[3] - sub_box[1]) / 2, fill=spec["accent"])
        draw.text((sub_box[0] + px - sl, sub_box[1] + py - st), spec["sub"], font=sub, fill=spec["accent_fg"])
        boxes.insert(len(name_boxes), sub_box)
    art.info["boxes"] = [tuple(value / 2 for value in box) for box in boxes]  # in Größe width × height
    return art


def green_panel(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Größte Fläche in Chroma-Grün (gefüllt, Glanzstellen eingeschlossen) und ihre weiche Kante."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    excess = g - np.maximum(r, b)
    core = ndimage.binary_closing((excess > 35) & (g > 50), iterations=2)  # Glanzlichter auf Folie schließen
    labels = measure.label(core)
    if labels.max() == 0:
        raise ValueError("keine grüne Fläche gefunden")
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    mask = ndimage.binary_fill_holes(labels == sizes.argmax())
    mask = ndimage.binary_opening(mask, iterations=1)
    mask = ndimage.binary_fill_holes(mask)
    if mask.mean() < 0.01:
        raise ValueError("grüne Fläche zu klein")
    near = ndimage.binary_dilation(mask, iterations=3)
    alpha = np.where(mask, 1.0, np.clip((excess - 8) / 40, 0, 1) * near)
    # die Mischpixel am Rand (halb grün, halb Packung) ganz überdecken, sonst bleibt ein heller Saum; die Kante
    # geglättet statt pixelgenau, sonst wird sie treppig
    soft = ndimage.gaussian_filter(ndimage.binary_dilation(mask, iterations=2).astype(float), 1.2)
    alpha = np.maximum(alpha, np.clip((soft - 0.5) * 2.5 + 0.5, 0, 1))
    return mask, alpha


def motifs(rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Nicht-grüne Bildteile in der Fläche (Butterlocke, Löffel, großer Glanz): bleiben sichtbar und liegen
    über dem Etikett; kleine Glanzpunkte schließt schon green_panel."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    excess = g - np.maximum(r, b)
    dark = rgb.mean(axis=2) < 70
    green = ndimage.binary_dilation((excess > 20) | ((excess > 5) & dark), iterations=2)
    glare = (rgb.mean(axis=2) > 200) & ((rgb.max(axis=2) - rgb.min(axis=2)) < 40)  # Glanz wird überdruckt
    labels = measure.label(ndimage.binary_opening(mask & ~green & ~glare, iterations=1))
    if labels.max() == 0:
        return np.zeros_like(mask)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    keep = np.isin(labels, np.nonzero(sizes > 0.002 * mask.sum())[0])
    return ndimage.binary_dilation(keep, iterations=1) & mask


def panel_shadow(rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Schlagschatten eines Motivs auf der grünen Fläche (dunkles, bläuliches Grün direkt am Rand, z. B. unter
    der Pizza): gehört zur Fläche, bekommt das Etikett und dunkelt es dort ab, statt grün stehen zu bleiben."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    tint = ((g - np.maximum(r, b)) > 4) & (b > r + 4) & (rgb.mean(axis=2) < 130) & ~mask
    tint &= ndimage.binary_dilation(mask, iterations=30)
    labels = measure.label(tint)
    if labels.max() == 0:
        return np.zeros_like(mask)
    touching = np.unique(labels[ndimage.binary_dilation(mask, iterations=2) & (labels > 0)])
    return np.isin(labels, touching[touching > 0])


def outside_pack(mask: np.ndarray, product: np.ndarray) -> bool:
    """Grüne Fläche als loses Kärtchen neben der Packung? An einer Packung grenzt über oder unter fast jeder
    Spalte der Fläche weitere Packung an; beim Kärtchen nur Hintergrund."""
    ys, xs = np.nonzero(mask)
    reach = max(6, int(0.12 * (ys.max() - ys.min())))
    solid = (product > 0.5) & ~ndimage.binary_dilation(mask, iterations=3)
    loose = columns = 0
    for x in range(xs.min(), xs.max() + 1, 2):
        col = np.nonzero(mask[:, x])[0]
        if len(col) < 3:
            continue
        columns += 1
        top, bottom = col[0], col[-1]
        if not (solid[max(top - 4 - reach, 0):max(top - 4, 0), x].any() or solid[bottom + 4:bottom + 4 + reach, x].any()):
            loose += 1
    return columns > 0 and loose / columns > 0.3


def other_green(rgb: np.ndarray, panel: np.ndarray) -> np.ndarray:
    """Weitere grüne Flächen außerhalb der Textfläche (z. B. Seitenwand); sie bekommen die Grundfarbe."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = ((g - np.maximum(r, b)) > 30) & (g > 45) & (b > r)  # Chroma-Grün ist bläulich, Blattgrün gelblich
    green &= ~ndimage.binary_dilation(panel, iterations=2)
    labels = measure.label(green)
    sizes = np.bincount(labels.ravel())
    keep = np.nonzero(sizes > green.size * 0.00003)[0]
    keep = keep[keep > 0]
    return ndimage.binary_dilation(np.isin(labels, keep), iterations=1) if len(keep) else np.zeros_like(panel)


def corners_and_edges(mask: np.ndarray, samples: int = 200):
    """Vier Ecken (oben links, oben rechts, unten rechts, unten links) und die vier Randkurven als (x, y)."""
    contour = max(measure.find_contours(np.pad(mask, 1).astype(float), 0.5), key=len)[:, ::-1] - 1  # (x, y)
    x, y = contour[:, 0], contour[:, 1]
    if np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) < 0:  # im Bild im Uhrzeigersinn ausrichten
        contour = contour[::-1]
    perimeter = np.sum(np.hypot(*np.diff(contour, axis=0).T))
    polygon = measure.approximate_polygon(contour, tolerance=max(2.0, perimeter * 0.01))[:-1]
    best, best_area = None, -1.0
    for quad in combinations(range(len(polygon)), 4):  # vier Punkte mit größter Fläche = Ecken
        pts = polygon[list(quad)]
        area = 0.5 * abs(np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]))
        if area > best_area:
            best, best_area = pts, area
    centre = best.mean(axis=0)
    best = best[np.argsort(np.arctan2(best[:, 1] - centre[1], best[:, 0] - centre[0]))]
    best = np.roll(best, -int(np.argmin(best[:, 0] + best[:, 1])), axis=0)  # oben links zuerst
    index = [int(np.argmin(np.hypot(*(contour - corner).T))) for corner in best]
    window = max(3, len(contour) // 40)  # Ecke auf den äußersten Konturpunkt in der Nähe ziehen
    for n, i in enumerate(index):
        near = [(i + k) % len(contour) for k in range(-window, window + 1)]
        far = max(near, key=lambda j: np.hypot(*(contour[j] - centre)))
        index[n], best[n] = far, contour[far]

    def path(a: int, b: int) -> np.ndarray:
        part = contour[a:b + 1] if a <= b else np.vstack([contour[a:], contour[:b + 1]])
        steps = np.r_[0, np.cumsum(np.hypot(*np.diff(part, axis=0).T))]
        t = np.linspace(0, steps[-1], samples)
        return np.c_[np.interp(t, steps, part[:, 0]), np.interp(t, steps, part[:, 1])]

    top = path(index[0], index[1])
    right = path(index[1], index[2])
    bottom = path(index[2], index[3])[::-1]
    left = path(index[3], index[0])[::-1]
    return best, top, right, bottom, left


def shape_issues(edges, cylinder: bool, scale: float = 1.0) -> list[str]:
    """Die Fläche muss ein Viereck mit geraden Rändern sein (bei Zylindern dürfen oben und unten gewölbt sein).
    Ein Motiv vor der Fläche (Milchstrahl, Butterlocke) verbiegt einen Rand oder verkürzt eine Kante."""
    lengths = [np.hypot(*(edge[-1] - edge[0])) for edge in edges]
    for a, b in ((0, 2), (1, 3)):
        if min(lengths[a], lengths[b]) < 0.6 * max(lengths[a], lengths[b]):
            return [f"Fläche verzerrt (Kanten {min(lengths[a], lengths[b]) / max(lengths[a], lengths[b]):.2f})"]
    def angle(edge) -> float:
        d = np.asarray(edge[-1], dtype=float) - np.asarray(edge[0], dtype=float)
        return math.degrees(math.atan2(d[1], d[0]))

    for (a, b), limit in (((1, 3), 24.0 if cylinder else 18.0), ((0, 2), 22.0)):  # Gegenseiten etwa gleich gerichtet
        skew = abs((angle(edges[a]) - angle(edges[b]) + 180) % 360 - 180)
        skew = min(skew, 180 - skew)
        if skew > limit:  # z. B. ein Löffel schneidet eine Ecke schräg ab
            return [f"Fläche schief ({skew:.0f}°)"]
    for index, full in enumerate(edges):
        edge = full[int(len(full) * 0.15):int(len(full) * 0.85)]  # ohne die (oft runden) Ecken
        chord = edge[-1] - edge[0]
        normal = np.array([-chord[1], chord[0]]) / max(np.hypot(*chord), 1)
        bend = np.abs((edge - edge[0]) @ normal).max() / max(np.hypot(*chord), 1)
        if bend > ((0.2 if index in (0, 2) else 0.08) if cylinder else 0.13):
            return [f"Rand gebogen ({bend:.2f})"]
    for full in edges:  # ausgefranst: Abstand zur geglätteten Kante (in Pixeln, Bild 1024 px)
        full = np.asarray(full, dtype=float)
        smooth = np.stack([ndimage.gaussian_filter1d(full[:, i], 8, mode="nearest") for i in (0, 1)], axis=1)
        cut = int(len(full) * 0.1)
        rough = float(np.hypot(*(full - smooth).T)[cut:len(full) - cut].mean()) * scale
        if rough > 1.5:
            return [f"Rand ausgefranst ({rough:.1f} px)"]
    return []


def line_corners(edges, fallback: np.ndarray) -> np.ndarray:
    """Ecken als Schnittpunkte von Geraden durch die Mitte jedes Rands: runde Ecken ziehen sie nicht nach innen."""
    lines = []
    for edge in edges:
        edge = np.asarray(edge, dtype=float)
        part = edge[int(len(edge) * 0.2):max(int(len(edge) * 0.8), int(len(edge) * 0.2) + 2)]
        centre = part.mean(axis=0)
        direction = np.linalg.svd(part - centre)[2][0]
        lines.append((centre, direction))
    result = []
    for a, b in ((0, 3), (0, 1), (2, 1), (2, 3)):  # oben-links, oben-rechts, unten-rechts, unten-links
        (p, d), (q, e) = lines[a], lines[b]
        matrix = np.array([d, -e]).T
        if abs(np.linalg.det(matrix)) < 1e-6:
            return fallback.astype(float)
        t = np.linalg.solve(matrix, q - p)[0]
        result.append(p + t * d)
    result = np.array(result)
    if np.abs(result - fallback).max() > 0.25 * np.ptp(fallback, axis=0).max():  # unplausibel: alte Ecken
        return fallback.astype(float)
    return result


def smooth_edge(edge, share: float = 0.08) -> np.ndarray:
    """Rand glätten (kleine Kerben, etwa ein Blatt am Rand, würden die Schrift zerreißen); Ecken bleiben."""
    edge = np.asarray(edge, dtype=float)
    smooth = np.stack([ndimage.gaussian_filter1d(edge[:, i], max(2.0, len(edge) * share), mode="nearest")
                       for i in (0, 1)], axis=1)
    t = np.linspace(0, 1, len(edge))[:, None]
    return smooth + (1 - t) * (edge[0] - smooth[0]) + t * (edge[-1] - smooth[-1])


def coons(top, right, bottom, left, corners, n: int = 160) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Bildpunkte P(u, v) des Coons-Netzes aus den vier Rändern; u läuft nach rechts, v nach unten."""
    u = np.linspace(0, 1, n)
    v = np.linspace(0, 1, n)
    U, V = np.meshgrid(u, v)

    def at(curve, t):
        s = np.linspace(0, 1, len(curve))
        return np.stack([np.interp(t, s, curve[:, 0]), np.interp(t, s, curve[:, 1])], axis=-1)

    T, B, L, R = at(top, U), at(bottom, U), at(left, V), at(right, V)
    tl, tr, br, bl = corners
    Uc, Vc = U[..., None], V[..., None]
    P = ((1 - Vc) * T + Vc * B + (1 - Uc) * L + Uc * R
         - ((1 - Uc) * (1 - Vc) * tl + Uc * (1 - Vc) * tr + (1 - Uc) * Vc * bl + Uc * Vc * br))
    return P, U, V


def cylinder_u(u_img: np.ndarray, x_left: float, x_right: float, axis: float, radius: float) -> np.ndarray:
    """Bild-u (gleichmäßig im Bild) in Etikett-u (gleichmäßig auf der Rundung) umrechnen."""
    s0 = np.clip((x_left - axis) / radius, -0.98, 0.98)
    s1 = np.clip((x_right - axis) / radius, -0.98, 0.98)
    theta = np.arcsin(np.clip(s0 + u_img * (s1 - s0), -1, 1))
    t0, t1 = math.asin(s0), math.asin(s1)
    return (theta - t0) / (t1 - t0) if t1 > t0 else u_img


@lru_cache(maxsize=1)
def rembg_session():
    from rembg import new_session

    return new_session("isnet-general-use")


def product_mask(image: Image.Image, smooth: bool = True) -> np.ndarray:
    """smooth=False für lose Ware: die Nachglättung von rembg schneidet runde Früchte unten gerade ab
    (Blindtest O4, Trauben), ohne sie bleibt die Kante rund und weich."""
    from rembg import remove

    session = rembg_session()
    mask = np.asarray(remove(image, session=session, only_mask=True, post_process_mask=smooth)).astype(float) / 255
    if not smooth:  # ohne Nachglättung bleiben kleine Splitter stehen (Blindtest O6): nur große Teile behalten
        parts = measure.label(mask > 0.5)
        sizes = np.bincount(parts.ravel())
        sizes[0] = 0
        if sizes.max() > 0:
            small = np.isin(parts, np.nonzero((sizes > 0) & (sizes < 0.01 * sizes.max()))[0])
            mask = mask * ~ndimage.binary_dilation(small, iterations=2)
        mask = fill_film_holes(image, mask)
    return mask


def fill_film_holes(image: Image.Image, mask: np.ndarray) -> np.ndarray:
    """Durchsichtige Folie hält rembg stellenweise für Hintergrund: Löcher im Beutelboden (Blindtest O10).
    Innere Löcher schließen, wenn darin Folie oder Ware zu sehen ist (dunkler als der helle Grund);
    Lücken mit reinem Hintergrund (Netzmaschen am Rand) bleiben offen."""
    inside = mask > 0.5
    holes = ndimage.binary_fill_holes(inside) & ~inside
    parts, count = ndimage.label(holes)
    if not count:
        return mask
    darkness = np.asarray(image.convert("L")).astype(float)
    means = ndimage.mean(darkness, parts, range(1, count + 1))
    fill = np.isin(parts, 1 + np.nonzero(np.asarray(means) < 228)[0])
    return np.maximum(mask, ndimage.gaussian_filter(fill.astype(float), 1.0))


def contrast(a: tuple, b: tuple) -> float:
    def lum(colour):
        values = [c / 255 for c in colour[:3]]
        values = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in values]
        return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2]
    high, low = sorted((lum(a), lum(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def pack_colours(spec: dict, rgb: np.ndarray, mask: np.ndarray, product: np.ndarray | None) -> dict:
    """Schrift direkt auf die Packung drucken statt auf ein Kärtchen: Grundfarbe = Farbe rund um die Fläche,
    wenn die einheitlich ist. Aufkleber (Eierkarton, Banderole) behalten ihre Farbe."""
    if spec.get("aufkleber"):
        return spec
    ring = ndimage.binary_dilation(mask, iterations=12) & ~ndimage.binary_dilation(mask, iterations=4)
    excess = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    ring &= excess < 12
    if product is not None:
        ring &= product > 0.5
    if ring.sum() < 200:
        return spec
    colours = rgb[ring]
    bins = (colours // 24).astype(int)  # häufigste Farbe rund um die Fläche (Foto daneben zählt nicht)
    codes = bins[:, 0] * 10000 + bins[:, 1] * 100 + bins[:, 2]
    values, counts = np.unique(codes, return_counts=True)
    main = values[counts.argmax()]
    near = np.abs(bins - np.array([main // 10000, main // 100 % 100, main % 100])).max(axis=1) <= 1
    if near.mean() < 0.35:  # keine vorherrschende Farbe: Kärtchen bleibt
        return spec
    bg = tuple(int(round(c)) for c in np.median(colours[near], axis=0))
    result = dict(spec, bg="#%02x%02x%02x" % bg, pack_bg=True)
    plain = "#ffffff" if contrast((255, 255, 255), bg) >= contrast((26, 26, 26), bg) else "#1a1a1a"

    def first(candidates: list[str], against: tuple, needed: float, fallback: str) -> str:
        return next((c for c in candidates if contrast(ImageColor.getrgb(c), against) >= needed), fallback)

    # Markenfarben der Vorgabe weiterverwenden (Schrift, Band), nur ohne Kontrast auf Weiß/Schwarz ausweichen
    result["fg"] = first([spec["fg"], spec["bg"], spec["accent"]], bg, 3.0, plain)
    result["accent"] = first([spec["accent"], spec["bg"], spec["fg"]], bg, 1.6, result["fg"])
    band = ImageColor.getrgb(result["accent"])
    white_or_dark = "#ffffff" if contrast((255, 255, 255), band) >= contrast((26, 26, 26), band) else "#1a1a1a"
    result["accent_fg"] = first([spec["accent_fg"], result["bg"]], band, 3.0, white_or_dark)
    return result


def light_map(rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Licht und Falten einer grünen Fläche relativ zu ihrem Median: grobes Licht voll, feine Struktur
    gedämpft, Bildrauschen weggeglättet, damit das Etikett nicht fleckig wirkt."""
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    step = max(1.0, rgb.shape[1] / 1024)
    inside = mask.astype(float)

    def blur(sigma: float) -> np.ndarray:  # nur innerhalb der Fläche mitteln, sonst hellt der Rand auf
        return ndimage.gaussian_filter(lum * inside, sigma) / np.maximum(ndimage.gaussian_filter(inside, sigma), 1e-3)

    broad, mid, fine = blur(25 * step), blur(6 * step), blur(1.6 * step)
    # Licht über die Fläche: ein glatter Verlauf (Polynom 2. Grades) voll, Abweichungen davon nur zum Teil,
    # sonst werden gemalte Glanzflecken auf dem Etikett zu Schmutz
    ys, xs = np.nonzero(mask)
    cy, cx, sy, sx = ys.mean(), xs.mean(), max(ys.std(), 1.0), max(xs.std(), 1.0)
    y, x = (ys - cy) / sy, (xs - cx) / sx
    terms = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], axis=1)
    coef, *_ = np.linalg.lstsq(terms, broad[mask], rcond=None)
    smooth = broad.copy()
    smooth[mask] = np.maximum(terms @ coef, 1.0)
    base = smooth * np.clip(broad / np.maximum(smooth, 1.0), 0.5, 1.5) ** 0.4
    base = base / max(float(np.median(base[mask])), 1.0)
    crease = np.clip(mid / np.maximum(broad, 1.0), 0.5, 1.5) ** 0.35  # Falten, Flecken: gedämpft (sonst Schmutz)
    detail = np.clip(fine / np.maximum(mid, 1.0), 0.5, 1.5) ** 0.35  # feine Struktur: schwach
    return base * crease * detail


def context_light(rgb: np.ndarray, mask: np.ndarray, product: np.ndarray | None) -> tuple[np.ndarray, float]:
    """Licht und Korn der Packung rund um die Fläche: Z-Image malt das Chroma-Grün fast ohne Schattierung,
    der Karton daneben hat sie. Aus den Pixeln desselben Materials (gleiche Farbart, beliebige Helligkeit)
    wird ein glatter Helligkeitsverlauf geschätzt und auf die Fläche übertragen; dazu die Körnung."""
    h, w = mask.shape
    ones = np.ones((h, w))
    ring = ndimage.binary_dilation(mask, iterations=28) & ~ndimage.binary_dilation(mask, iterations=4)
    excess = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    ring &= (excess < 12) & (rgb.mean(axis=2) > 25)
    if product is not None:
        ring &= product > 0.5
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    fine = lum - ndimage.gaussian_filter(lum, 1.2)
    if ring.sum() < 300:
        return ones, 0.0
    colours = rgb[ring]
    chroma = colours / np.maximum(colours.sum(axis=1, keepdims=True), 1)
    bins = np.round(chroma[:, :2] / 0.02).astype(int)
    codes = bins[:, 0] * 1000 + bins[:, 1]
    values, counts = np.unique(codes, return_counts=True)
    main = values[counts.argmax()]
    same = np.abs(bins - np.array([main // 1000, main % 1000])).max(axis=1) <= 1
    if same.sum() < 300 or same.mean() < 0.3:
        return ones, 0.0
    ys, xs = np.nonzero(ring)
    ys, xs, values = ys[same], xs[same], lum[ring][same]
    noise = float(np.std(fine[ring][same]))
    my, mx = np.nonzero(mask)
    cy, cx, sy, sx = my.mean(), mx.mean(), max(my.std(), 1), max(mx.std(), 1)

    def terms(yy: np.ndarray, xx: np.ndarray, full: bool) -> np.ndarray:
        y, x = (yy - cy) / sy, (xx - cx) / sx
        cols = [np.ones_like(x), x, y] + ([x * x, y * y, x * y] if full else [])
        return np.stack(cols, axis=1)

    # nur Licht von mehreren Seiten erlaubt eine Krümmung, sonst nur eine schräge Ebene
    sides = {(int(np.sign(round((x - cx) / sx))), int(np.sign(round((y - cy) / sy)))) for y, x in zip(ys[::25], xs[::25])}
    full = len(sides) >= 5
    keep = np.ones(len(values), bool)
    for _ in range(3):  # robust: Ausreißer (Druck, Glanz) zweimal herausnehmen
        coef, *_ = np.linalg.lstsq(terms(ys[keep], xs[keep], full), values[keep], rcond=None)
        resid = values - terms(ys, xs, full) @ coef
        keep = np.abs(resid) < 2 * max(resid[keep].std(), 1.0)
    fitted = terms(my, mx, full) @ coef
    level = max(float(np.median(fitted)), 1.0)
    light = ones.copy()
    light[my, mx] = np.clip(fitted / level, 0.72, 1.18)
    light = ndimage.gaussian_filter(light, 2.0)
    return light, noise


def grain(rgb: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Feines Korn des Fotos in der Fläche (Helligkeit minus leicht geglättet): aufs Etikett gelegt, damit
    es nicht sauberer aussieht als der Rest des Bildes."""
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    return np.where(mask, lum - ndimage.gaussian_filter(lum, 1.2), 0.0)


def overlay(image: Image.Image, spec: dict, product: np.ndarray | None,
            second_panel: bool = True) -> tuple[Image.Image, list[str]]:
    """Etikett einsetzen; liefert das Bild und Befunde (leer = sauber). Eine zweite große grüne Fläche
    (Butter: Oberseite und Front) bekommt danach ein eigenes Etikett."""
    issues: list[str] = []
    given = spec
    rgb = np.asarray(image.convert("RGB")).astype(float)
    mask, alpha = green_panel(rgb)
    # zweite Fläche: ganz überdrucken (keine Motive, kein Licht aus gemalten Dingen darin, z. B. Löffel)
    motif = motifs(rgb, mask) if second_panel else np.zeros_like(mask)
    shadow = panel_shadow(rgb, mask) if second_panel else np.zeros_like(mask)
    alpha = np.maximum(alpha, ndimage.gaussian_filter(shadow.astype(float), 0.8) * 1.6).clip(0, 1)
    alpha = alpha * (1 - ndimage.gaussian_filter(motif.astype(float), 1.2))
    visible = mask & ~motif
    corners, top, right, bottom, left = corners_and_edges(mask)
    issues += shape_issues((top, right, bottom, left), spec.get("form") == "zylinder", 1024 / rgb.shape[1])
    excess = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])  # Fläche läuft weich ins Motiv aus?
    ring = ndimage.binary_dilation(mask, iterations=20) & ~ndimage.binary_dilation(mask, iterations=4)
    if ring.any() and ((excess > 12) & (excess <= 35))[ring].mean() > 0.15:
        issues.append("Fläche läuft aus")
    width = int((np.hypot(*(corners[1] - corners[0])) + np.hypot(*(corners[2] - corners[3]))) / 2)
    height = int((np.hypot(*(corners[3] - corners[0])) + np.hypot(*(corners[2] - corners[1]))) / 2)
    if spec.get("form") == "zylinder" and product is not None:  # sichtbare Breite = Zylinder ohne Verkürzung
        mid = int(np.clip(corners[:, 1].mean(), 0, rgb.shape[0] - 1))
        xs = np.nonzero(product[mid] > 0.5)[0]
        if len(xs):
            axis, radius = (xs[0] + xs[-1]) / 2, (xs[-1] - xs[0]) / 2
            arc = radius * (math.asin(np.clip((corners[:, 0].max() - axis) / radius, -0.98, 0.98))
                            - math.asin(np.clip((corners[:, 0].min() - axis) / radius, -0.98, 0.98)))
            width = max(width, int(arc))
    if product is not None and outside_pack(mask, product):
        issues.append("Fläche ragt über die Packung")
    spec = pack_colours(spec, rgb, mask, product)
    art = design(spec, max(width, 40), max(height, 20))
    img_grid = art_grid = None
    region = ndimage.binary_dilation(mask | shadow, iterations=4)
    ys, xs = np.nonzero(region)
    if spec.get("form") == "zylinder":  # Coons-Netz folgt den gewölbten, geglätteten Rändern
        P, U, V = coons(*(smooth_edge(edge) for edge in (top, right, bottom, left)), corners)
        points = P.reshape(-1, 2)
        u = griddata(points, U.ravel(), (xs, ys), method="linear")
        v = griddata(points, V.ravel(), (xs, ys), method="linear")
        near_u = griddata(points, U.ravel(), (xs, ys), method="nearest")
        near_v = griddata(points, V.ravel(), (xs, ys), method="nearest")
        u, v = np.where(np.isnan(u), near_u, u), np.where(np.isnan(v), near_v, v)
    else:  # flach: reine Perspektive aus den vier Ecken, damit runde Ecken die Schrift nicht verbiegen
        square = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], dtype=float)
        target = line_corners((top, right, bottom, left), corners)
        if hasattr(ProjectiveTransform, "from_estimate"):  # scikit-image ≥ 0.26
            projection = ProjectiveTransform.from_estimate(square, target)
        else:
            projection = ProjectiveTransform()
            projection.estimate(square, target)
        u, v = projection.inverse(np.stack([xs, ys], axis=1).astype(float)).T
        grid = np.stack(np.meshgrid(np.linspace(0, 1, 160), np.linspace(0, 1, 160)), axis=-1)
        P = projection(grid.reshape(-1, 2)).reshape(160, 160, 2)
    if spec.get("form") == "zylinder" and product is not None:
        mid = int(np.clip(corners[:, 1].mean(), 0, rgb.shape[0] - 1))
        row = np.nonzero(product[mid] > 0.5)[0]
        if len(row):
            axis, radius = (row[0] + row[-1]) / 2, (row[-1] - row[0]) / 2
            u = cylinder_u(np.clip(u, 0, 1), corners[:, 0].min(), corners[:, 0].max(), axis, radius)
            img_grid = np.linspace(0, 1, 512)
            art_grid = cylinder_u(img_grid, corners[:, 0].min(), corners[:, 0].max(), axis, radius)
    scale = art.width / max(width, 1)
    # so weich wie ein Foto: Druckkanten sind im Bild etwa 1,5 px breit, nicht rechnerscharf
    art_np = np.asarray(art.filter(ImageFilter.GaussianBlur(max(0.8, scale * 0.75)))).astype(float)
    ax = np.clip(u, 0, 1) * (art.width - 1)
    ay = np.clip(v, 0, 1) * (art.height - 1)
    sampled = np.stack([ndimage.map_coordinates(art_np[..., c], [ay, ax], order=1) for c in range(3)], axis=-1)
    # Licht und Falten: Helligkeit der grünen Fläche relativ zu ihrem Median
    panel_light = light_map(rgb, visible | shadow)
    around, noise = context_light(rgb, mask, product)
    spread = np.percentile(panel_light[visible], [5, 95]) if visible.any() else np.array([1.0, 1.0])
    if not second_panel:
        panel_light = around
    elif spread[1] / max(spread[0], 1e-3) < 1.15:  # Fläche selbst fast ohne Licht: das der Packung übernehmen
        panel_light = panel_light * around
    shade = np.clip(panel_light, 0.25, 1.7)[ys, xs][:, None]
    lit = sampled * np.minimum(shade, 1.0)
    # Glanz weich und begrenzt, sonst wird ein halbes Wort blass („Sonne“)
    gloss = ndimage.gaussian_filter(np.clip(panel_light - 1.0, 0, 1), 3.0)[ys, xs][:, None]
    lit = lit + (255 - lit) * np.minimum(gloss * 0.85, 0.45)
    own = grain(rgb, visible | shadow) if second_panel else np.zeros(mask.shape)  # sonst Löffel-Umriss als Prägung
    lit = lit + 0.8 * own[ys, xs][:, None]
    # Papier ist glatter als Pappe oder Karton daneben: höchstens ein leichtes Korn
    target = min(noise * 0.6, 2.2)
    missing = math.sqrt(max(target ** 2 - float(np.std(own[visible])) ** 2, 0.0)) if visible.any() else 0.0
    if missing > 0.3:  # Papierkorn wie die Packung daneben, nicht glatter
        rng = np.random.default_rng(len(ys))
        paper = ndimage.gaussian_filter(rng.normal(0, 1, rgb.shape[:2]), 0.6)
        paper = paper / max(float(paper.std()), 1e-3) * missing
        lit = lit + paper[ys, xs][:, None]
    out = rgb.copy()
    a = alpha[ys, xs][:, None]
    out[ys, xs] = a * lit + (1 - a) * rgb[ys, xs]
    # Schrift verdeckt? Etikett-Raster mit den Stellen vergleichen, die im Bild wirklich sichtbar sind
    gh, gw = max(art.height // 6, 8), max(art.width // 6, 8)
    inside = visible[ys, xs]
    seen = np.zeros((gh, gw), bool)
    seen[np.clip(np.round(np.clip(v[inside], 0, 1) * (gh - 1)).astype(int), 0, gh - 1),
         np.clip(np.round(np.clip(u[inside], 0, 1) * (gw - 1)).astype(int), 0, gw - 1)] = True
    seen = ndimage.binary_fill_holes(ndimage.binary_dilation(seen, iterations=2))
    small = np.asarray(art.resize((gw, gh), Image.BOX)).astype(float)
    ink = np.abs(small - np.array(ImageColor.getrgb(spec["bg"]))).sum(axis=2) > 90
    for x0, y0, x1, y1 in art.info.get("boxes", []):  # jedes Textelement einzeln (Name, Zusatz, Menge)
        cell = (slice(int(y0 * 2 / art.height * gh), int(np.ceil(y1 * 2 / art.height * gh)) + 1),
                slice(int(x0 * 2 / art.width * gw), int(np.ceil(x1 * 2 / art.width * gw)) + 1))
        hidden = (ink[cell] & ~seen[cell]).sum() / max(ink[cell].sum(), 1)
        # zweite Probe vorwärts: Punkte des Textfelds über das Netz ins Bild legen, liegen sie auf der Fläche?
        fu, fv = np.meshgrid(np.linspace(x0, x1, 24) * 2 / art.width, np.linspace(y0, y1, 10) * 2 / art.height)
        if art_grid is not None:
            fu = np.interp(fu, art_grid, img_grid)
        n = P.shape[0] - 1
        px = ndimage.map_coordinates(P[..., 0], [fv.ravel() * n, fu.ravel() * n], order=1)
        py = ndimage.map_coordinates(P[..., 1], [fv.ravel() * n, fu.ravel() * n], order=1)
        on = ndimage.binary_dilation(visible, iterations=2)[np.clip(np.round(py).astype(int), 0, mask.shape[0] - 1),
                                                           np.clip(np.round(px).astype(int), 0, mask.shape[1] - 1)]
        hidden = max(hidden, 1 - on.mean())
        if hidden > 0.02:
            issues.append(f"Schrift verdeckt ({hidden:.0%})")
            break
    # weitere grüne Flächen in der Grundfarbe, mit ihrem eigenen Licht
    extra = other_green(out, mask)
    second = None
    if second_panel and extra.any():
        parts = measure.label(extra)
        sizes = np.bincount(parts.ravel())
        sizes[0] = 0
        if sizes.max() >= 0.3 * mask.sum():
            second = parts == sizes.argmax()
            extra &= ~second
    if extra.any():
        light = np.clip(light_map(rgb, extra), 0.25, 1.7)[extra][:, None]
        base = np.array(ImageColor.getrgb(spec["bg"]), dtype=float)[None, :] * np.minimum(light, 1.0)
        out[extra] = base + (255 - base) * np.clip(light - 1.0, 0, 1) * 0.85
    # grüne Säume um die Flächen entfernen
    ring = ndimage.binary_dilation(mask | extra, iterations=12) & ~mask
    keep_green = ndimage.binary_dilation(second, iterations=3) if second is not None else np.zeros_like(mask)
    ring &= ~keep_green  # die zweite Fläche bleibt grün für den nächsten Durchgang
    r, g, b = out[..., 0], out[..., 1], out[..., 2]
    limit = np.maximum(r, b) + 4
    g[ring] = np.minimum(g[ring], limit[ring])
    rest = ((out[..., 1] - np.maximum(out[..., 0], out[..., 2])) > 35) & (out[..., 1] > 50) & (out[..., 2] > out[..., 0])
    rest &= ~keep_green
    pieces = np.bincount(measure.label(rest).ravel())[1:]
    if rest.mean() > 0.0005 or (len(pieces) and pieces.max() > 40 * (rest.size / 1024 ** 2)):
        issues.append(f"Grünreste ({rest.sum()} px)")
    near = ndimage.binary_dilation(mask, iterations=30) & ~mask  # Schatten in Chroma-Grün neben der Fläche
    dark = ((out[..., 1] - np.maximum(out[..., 0], out[..., 2])) > 8) & (out[..., 2] > out[..., 0] + 6)
    dark &= near & (out.mean(axis=2) < 110) & ~keep_green
    pieces = np.bincount(measure.label(dark).ravel())[1:]
    if len(pieces) and pieces.max() > 60 * (dark.size / 1024 ** 2):
        issues.append(f"dunkle Grünreste ({pieces.max()} px)")
    final = Image.fromarray(np.clip(out, 0, 255).astype("uint8"))
    if second is not None:
        final, more = overlay(final, dict(given, leer=True), product, second_panel=False)
        issues += [f"zweite Fläche: {issue}" for issue in more]
    return final, issues


# Packungen mit durchsichtigen Teilen (Schale): dort zusätzlich der Farbabgleich mit dem Hintergrund. Netze
# (Zwiebeln, Kartoffeln) nicht: rembg hält das Netz, der Farbabgleich ließ rötliche Schattenreste stehen (13.12.).
SEE_THROUGH = {"strawberries_500"}


def on_white(image: Image.Image, product: np.ndarray, see_through: bool = True) -> Image.Image:
    """Produkt auf reines Weiß, ohne künstlichen Standschatten (GS1-Bildregeln, Blindbewertung)."""
    rgb = np.asarray(image.convert("RGB")).astype(float)
    background = np.full_like(rgb, 255.0)
    if not see_through:  # sonst bleiben Schattenfetzen unter den Früchten stehen
        a = product[..., None]
        return Image.fromarray(np.clip(a * rgb + (1 - a) * background, 0, 255).astype("uint8"))
    # Durchsichtiges (Schale, Netz, Folie) hält rembg oft für Hintergrund: alles, was sich deutlich vom
    # geschätzten Hintergrund unterscheidet, bleibt stehen.
    free = (product < 0.1).astype(float)
    weight = ndimage.gaussian_filter(free, 20)
    estimate = np.stack([ndimage.gaussian_filter(rgb[..., c] * free, 20) for c in range(3)], axis=-1)
    estimate /= np.maximum(weight, 1e-3)[..., None]
    diff = rgb - estimate  # Schatten unterscheiden sich vor allem in der Helligkeit, Dinge in der Farbe
    luma = diff.mean(axis=2)
    distance = (np.abs(diff - luma[..., None]).sum(axis=2) + 0.35 * np.maximum(luma, 0)
                + 0.12 * np.maximum(-luma, 0))  # dunkler als der Grund = meist Schatten
    a = np.maximum(product, np.clip((distance - 22) / 30, 0, 1))[..., None]
    return Image.fromarray(np.clip(a * rgb + (1 - a) * background, 0, 255).astype("uint8"))


def frame(image: Image.Image, size: int, fill: float = 0.88) -> Image.Image:
    """Ware mittig, längste Seite ≈ 88 % des Bildes, ringsum weißer Rand (Shop-Bildaufbau; Blindtest O3:
    Netz bis an den Rand bzw. Motiv nur 73 % groß kosteten Punkte). Höchstens 1,35-fach vergrößern."""
    rgb = np.asarray(image.convert("RGB")).astype(float)
    ys, xs = np.nonzero((255 - rgb).max(axis=2) > 10)
    if not len(xs):
        return image
    crop = image.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    scale = min(fill * size / max(crop.width, crop.height), 1.35)
    crop = crop.resize((max(1, round(crop.width * scale)), max(1, round(crop.height * scale))), Image.LANCZOS)
    canvas = Image.new("RGB", (size, size), (255, 255, 255))
    canvas.paste(crop, ((size - crop.width) // 2, (size - crop.height) // 2))
    return canvas


def process(source: Path, target: Path, key: str, px: int = 1024, keep_bg: bool = False) -> list[str]:
    """Bild fertigstellen; liefert die Befunde (leer = sauber, dann Sicht- und Blindprüfung)."""
    image = Image.open(source).convert("RGB")
    if image.width < px:
        image = image.resize((px, px * image.height // image.width), Image.LANCZOS)
    if key not in LABELS:  # lose Ware ohne Etikett: nur freistellen
        frame(on_white(image, product_mask(image, smooth=False), key in SEE_THROUGH), px).save(target, quality=93)
        return []
    product = None if keep_bg else product_mask(image)  # für die Zylinder-Rundung
    result, issues = overlay(image, LABELS[key], product)
    if not keep_bg:  # Freistellen erst auf dem fertigen Bild: die grüne Fläche verwirrt die Maske
        found = product_mask(result)
        # das Etikett gehört immer zum Produkt: Weiß an Weiß hält rembg sonst für Hintergrund („Hähnch…“)
        label, _ = green_panel(np.asarray(image).astype(float))
        label = ndimage.binary_dilation(label, iterations=2).astype(float)
        if (label > 0.5).any() and (found[label > 0.5] < 0.5).mean() > 0.01:
            found = np.maximum(found, ndimage.gaussian_filter(label, 1.0))
        result = frame(on_white(result, found, key in SEE_THROUGH), px)
    result.save(target, quality=93)
    return issues


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("key", help="Basic-Typ; ohne Etikett (lose Ware) wird nur freigestellt")
    parser.add_argument("--px", type=int, default=1024)
    parser.add_argument("--keep-bg", action="store_true")
    args = parser.parse_args()
    issues = process(args.source, args.target, args.key, args.px, args.keep_bg)
    print("; ".join(issues) or "sauber")


if __name__ == "__main__":
    main()
