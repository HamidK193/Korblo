"""Rendert alle Korblo-App-Symbole aus docs/brand/korblo-icon.svg ("k" mit Ring).

Nutzt libcairo direkt per ctypes, damit keine Python-Pakete noetig sind
(Linux/macOS mit installiertem Cairo). Die Form ("k" aus Fredoka Bold als Pfad,
Ring als Kreis) kommt ausschliesslich aus der SVG-Datei.

    python3 scripts/render_brand_icons.py
"""

from __future__ import annotations

import ctypes
import ctypes.util
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs/brand/korblo-icon.svg"

# Markenfarben, siehe docs/BRANDING.md
AUBERGINE = "#2D1B3D"
CREME = "#FFF8EE"
TOMATE = "#D23A22"
TOMATE_HELL = "#E0492F"  # Ring auf dunklem Grund

_lib = ctypes.util.find_library("cairo")
if not _lib:
    raise SystemExit("libcairo nicht gefunden")
cairo = ctypes.CDLL(_lib)
cairo.cairo_image_surface_create.restype = ctypes.c_void_p
cairo.cairo_image_surface_create.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
cairo.cairo_create.restype = ctypes.c_void_p
cairo.cairo_create.argtypes = [ctypes.c_void_p]
for name in ("cairo_destroy", "cairo_fill", "cairo_stroke", "cairo_paint", "cairo_close_path", "cairo_new_path"):
    getattr(cairo, name).argtypes = [ctypes.c_void_p]
cairo.cairo_surface_destroy.argtypes = [ctypes.c_void_p]
cairo.cairo_surface_write_to_png.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
cairo.cairo_surface_write_to_png.restype = ctypes.c_int
cairo.cairo_set_source_rgba.argtypes = [ctypes.c_void_p] + [ctypes.c_double] * 4
for name in ("cairo_move_to", "cairo_line_to", "cairo_translate", "cairo_scale"):
    getattr(cairo, name).argtypes = [ctypes.c_void_p, ctypes.c_double, ctypes.c_double]
cairo.cairo_curve_to.argtypes = [ctypes.c_void_p] + [ctypes.c_double] * 6
cairo.cairo_arc.argtypes = [ctypes.c_void_p] + [ctypes.c_double] * 5
cairo.cairo_set_line_width.argtypes = [ctypes.c_void_p, ctypes.c_double]

FORMAT_ARGB32, FORMAT_RGB24 = 0, 1


def load_icon_shape() -> tuple[list[tuple[str, list[float]]], tuple[float, float, float, float]]:
    """Liest den k-Pfad (nur M/L/C/Z, absolut) und den Ring aus der SVG-Quelle."""
    svg = SOURCE.read_text(encoding="utf-8")
    d = re.search(r'<path id="k"[^>]* d="([^"]+)"', svg).group(1)
    ring = re.search(r'<circle id="ring" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"[^>]*stroke-width="([\d.]+)"', svg)
    commands = [(m.group(1), [float(v) for v in m.group(2).split()])
                for m in re.finditer(r"([MLCZ])([^MLCZ]*)", d)]
    return commands, tuple(float(v) for v in ring.groups())  # type: ignore[return-value]


K_PATH, RING = load_icon_shape()
# Sichtbarer Inhalt (k und Ring) im 100er-Raster, für zentrierte Varianten ohne Kachel.
CONTENT_CENTER = (54.0, 48.2)


def source(cr, hex_color: str) -> None:
    value = hex_color.lstrip("#")
    r, g, b = (int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))
    cairo.cairo_set_source_rgba(cr, r, g, b, 1.0)


def draw_k(cr, letter: str, ring: str) -> None:
    cairo.cairo_new_path(cr)
    for cmd, v in K_PATH:
        if cmd == "M":
            cairo.cairo_move_to(cr, v[0], v[1])
        elif cmd == "L":
            cairo.cairo_line_to(cr, v[0], v[1])
        elif cmd == "C":
            cairo.cairo_curve_to(cr, *v[:6])
        elif cmd == "Z":
            cairo.cairo_close_path(cr)
    source(cr, letter)
    cairo.cairo_fill(cr)

    cx, cy, r, width = RING
    cairo.cairo_new_path(cr)
    cairo.cairo_arc(cr, cx, cy, r, 0, 2 * math.pi)
    cairo.cairo_set_line_width(cr, width)
    source(cr, ring)
    cairo.cairo_stroke(cr)


def rounded_rect(cr, size: float, radius: float) -> None:
    cairo.cairo_new_path(cr)
    cairo.cairo_arc(cr, size - radius, radius, radius, -math.pi / 2, 0)
    cairo.cairo_arc(cr, size - radius, size - radius, radius, 0, math.pi / 2)
    cairo.cairo_arc(cr, radius, size - radius, radius, math.pi / 2, math.pi)
    cairo.cairo_arc(cr, radius, radius, radius, math.pi, 3 * math.pi / 2)
    cairo.cairo_close_path(cr)


def render(path: Path, size: int, *, tile: str | None, rounded: bool = False,
           letter: str = CREME, ring: str = TOMATE_HELL, content: float | None = None) -> None:
    """tile=None: transparent. content=Anteil der Bildbreite für das 100er-Raster ohne Kachel."""
    opaque = tile is not None and not rounded
    surface = cairo.cairo_image_surface_create(FORMAT_RGB24 if opaque else FORMAT_ARGB32, size, size)
    cr = cairo.cairo_create(surface)

    if tile is not None:
        if rounded:
            rounded_rect(cr, size, size * 0.23)
            source(cr, tile)
            cairo.cairo_fill(cr)
        else:
            source(cr, tile)
            cairo.cairo_paint(cr)

    if content is None:
        # Wie im Entwurf: k und Ring in der 100er-Kachel.
        cairo.cairo_scale(cr, size / 100, size / 100)
    else:
        scale = size * content / 100
        cairo.cairo_translate(cr, size / 2, size / 2)
        cairo.cairo_scale(cr, scale, scale)
        cairo.cairo_translate(cr, -CONTENT_CENTER[0], -CONTENT_CENTER[1])
    draw_k(cr, letter, ring)

    path.parent.mkdir(parents=True, exist_ok=True)
    if cairo.cairo_surface_write_to_png(surface, str(path).encode()) != 0:
        raise SystemExit(f"PNG konnte nicht geschrieben werden: {path}")
    cairo.cairo_destroy(cr)
    cairo.cairo_surface_destroy(surface)
    print(f"{path.relative_to(ROOT)} ({size}x{size})")


def main() -> None:
    ios = ROOT / "ios/Preisfuchs/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png"
    web = ROOT / "web/public"
    expo = ROOT / "mobile/assets/images"

    # iOS und Expo: quadratisch und deckend, die Ecken rundet das System.
    render(ios, 1024, tile=AUBERGINE)
    render(expo / "icon.png", 1024, tile=AUBERGINE)

    # Web: abgerundete Kachel für Favicon und PWA.
    render(web / "brand-mark.png", 512, tile=AUBERGINE, rounded=True)
    render(web / "brand-mark-192.png", 192, tile=AUBERGINE, rounded=True)

    # Expo: Logo in der App, Favicon und Startbild (auf Creme).
    render(expo / "brand-mark.png", 256, tile=AUBERGINE, rounded=True)
    render(expo / "favicon.png", 64, tile=AUBERGINE, rounded=True)
    render(expo / "splash-icon.png", 512, tile=None, letter=AUBERGINE, ring=TOMATE, content=1.35)

    # Android: Vordergrund innerhalb der sicheren Zone (66 %), einfarbige Maske.
    render(expo / "android-icon-foreground.png", 432, tile=None, content=0.95)
    render(expo / "android-icon-background.png", 512, tile=AUBERGINE)
    render(expo / "android-icon-monochrome.png", 432, tile=None, letter="#FFFFFF", ring="#FFFFFF", content=0.95)


if __name__ == "__main__":
    main()
