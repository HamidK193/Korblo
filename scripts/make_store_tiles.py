"""Quadratische Händlerlogo-Kacheln aus den Wikimedia-Renderings bauen.

Die Originale (mobile/assets/images/stores/*.png) haben sehr unterschiedliche
Seitenverhältnisse (Rewe 2,9:1, Edeka 0,8:1). In einem Quadrat wirken breite Logos
dadurch winzig. Die Kacheln gleichen das aus: Logos mit eigener Grundfarbe füllen die
Kachel in dieser Farbe, freistehende Logos stehen gleich groß auf Weiß.

Aufruf: python scripts/make_store_tiles.py  (braucht Pillow)
Ergebnis: mobile/assets/images/stores/tiles/ und web/src/assets/stores/
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "mobile/assets/images/stores"
TARGETS = [SOURCE / "tiles", ROOT / "web/src/assets/stores"]
SIZE = 256

# Grundfarbe der Kachel (None = Weiß) und Anteil der Kachelbreite/-höhe für das Logo.
TILES = {
    "aldi": (None, 0.94),
    "aldi_nord": (None, 0.94),
    "edeka": ((2, 122, 191), 1.0),
    "kaufland": (None, 0.96),
    "lidl": (None, 1.0),
    "netto": (None, 0.92),
    "norma": ((255, 204, 51), 0.96),
    "penny": ((205, 20, 20), 1.0),
    "rewe": ((204, 7, 30), 0.9),
}


def content_box(image: Image.Image) -> tuple[int, int, int, int]:
    """Rahmen um alles, was weder durchsichtig noch fast weiß ist."""
    rgba = image.convert("RGBA")
    mask = Image.new("L", rgba.size, 0)
    pixels, out = rgba.load(), mask.load()
    for y in range(rgba.height):
        for x in range(rgba.width):
            r, g, b, a = pixels[x, y]
            if a > 40 and not (r > 240 and g > 240 and b > 240):
                out[x, y] = 255
    return mask.getbbox() or (0, 0, rgba.width, rgba.height)


def make_tile(name: str, background, share: float) -> Image.Image:
    logo = Image.open(SOURCE / f"{name}.png").convert("RGBA")
    logo = logo.crop(content_box(logo))
    tile = Image.new("RGBA", (SIZE, SIZE), (*(background or (255, 255, 255)), 255))
    box = SIZE * share
    scale = min(box / logo.width, box / logo.height)
    logo = logo.resize((round(logo.width * scale), round(logo.height * scale)), Image.LANCZOS)
    tile.alpha_composite(logo, ((SIZE - logo.width) // 2, (SIZE - logo.height) // 2))
    return tile.convert("RGB")


def main() -> None:
    for target in TARGETS:
        target.mkdir(parents=True, exist_ok=True)
    for name, (background, share) in TILES.items():
        tile = make_tile(name, background, share)
        for target in TARGETS:
            tile.save(target / f"{name}.png", optimize=True)


if __name__ == "__main__":
    main()
