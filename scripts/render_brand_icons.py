"""Rendert alle Korblo-App-Symbole aus einer gemeinsamen Korb-Geometrie.

Nutzt libcairo direkt per ctypes, damit keine Python-Pakete noetig sind
(Linux/macOS mit installiertem Cairo). Quelle der Form: docs/brand/korblo-mark.svg.

    python3 scripts/render_brand_icons.py
"""

from __future__ import annotations

import ctypes
import ctypes.util
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Markenfarben, siehe docs/BRANDING.md
TOMATE = "#D23A22"
AUBERGINE = "#2D1B3D"
BUTTER = "#FFE7A3"
CREME = "#FFF8EE"

_lib = ctypes.util.find_library("cairo")
if not _lib:
    raise SystemExit("libcairo nicht gefunden")
cairo = ctypes.CDLL(_lib)
cairo.cairo_image_surface_create.restype = ctypes.c_void_p
cairo.cairo_image_surface_create.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
cairo.cairo_create.restype = ctypes.c_void_p
cairo.cairo_create.argtypes = [ctypes.c_void_p]
for name in ("cairo_destroy", "cairo_fill", "cairo_stroke", "cairo_paint", "cairo_close_path",
             "cairo_new_path", "cairo_save", "cairo_restore"):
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
cairo.cairo_set_line_cap.argtypes = [ctypes.c_void_p, ctypes.c_int]
cairo.cairo_set_line_join.argtypes = [ctypes.c_void_p, ctypes.c_int]
cairo.cairo_set_operator.argtypes = [ctypes.c_void_p, ctypes.c_int]

FORMAT_ARGB32, FORMAT_RGB24 = 0, 1
LINE_CAP_ROUND, LINE_JOIN_ROUND = 1, 1
OPERATOR_CLEAR = 0

# Sichtbare Ausdehnung des Korbs im 100er-Raster (inkl. Strichbreite).
MARK_CENTER = (50.0, 54.0)


def rgb(hex_color: str) -> tuple[float, float, float]:
    value = hex_color.lstrip("#")
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def source(cr, hex_color: str) -> None:
    r, g, b = rgb(hex_color)
    cairo.cairo_set_source_rgba(cr, r, g, b, 1.0)


def quad_to(cr, start, control, end) -> None:
    c1 = (start[0] + 2 / 3 * (control[0] - start[0]), start[1] + 2 / 3 * (control[1] - start[1]))
    c2 = (end[0] + 2 / 3 * (control[0] - end[0]), end[1] + 2 / 3 * (control[1] - end[1]))
    cairo.cairo_curve_to(cr, *c1, *c2, *end)


def draw_mark(cr, handle: str, bowl: str, smile: str | None, cut_smile: bool = False) -> None:
    """Zeichnet den Korb im 100er-Raster (wie korblo-mark.svg)."""
    cairo.cairo_set_line_cap(cr, LINE_CAP_ROUND)
    cairo.cairo_set_line_join(cr, LINE_JOIN_ROUND)

    cairo.cairo_new_path(cr)
    cairo.cairo_move_to(cr, 30, 47)
    cairo.cairo_curve_to(cr, 30, 22, 70, 22, 70, 47)
    cairo.cairo_set_line_width(cr, 7)
    source(cr, handle)
    cairo.cairo_stroke(cr)

    cairo.cairo_new_path(cr)
    cairo.cairo_move_to(cr, 18, 46)
    cairo.cairo_line_to(cr, 82, 46)
    cairo.cairo_line_to(cr, 75, 76)
    quad_to(cr, (75, 76), (73.5, 83), (66.5, 83))
    cairo.cairo_line_to(cr, 33.5, 83)
    quad_to(cr, (33.5, 83), (26.5, 83), (25, 76))
    cairo.cairo_close_path(cr)
    source(cr, bowl)
    cairo.cairo_fill(cr)

    if smile is None and not cut_smile:
        return
    cairo.cairo_new_path(cr)
    cairo.cairo_move_to(cr, 39, 60)
    quad_to(cr, (39, 60), (50, 70), (61, 60))
    cairo.cairo_set_line_width(cr, 5.5)
    if cut_smile:
        cairo.cairo_save(cr)
        cairo.cairo_set_operator(cr, OPERATOR_CLEAR)
        cairo.cairo_stroke(cr)
        cairo.cairo_restore(cr)
    else:
        source(cr, smile)
        cairo.cairo_stroke(cr)


def rounded_rect(cr, size: float, radius: float) -> None:
    cairo.cairo_new_path(cr)
    cairo.cairo_arc(cr, size - radius, radius, radius, -math.pi / 2, 0)
    cairo.cairo_arc(cr, size - radius, size - radius, radius, 0, math.pi / 2)
    cairo.cairo_arc(cr, radius, size - radius, radius, math.pi / 2, math.pi)
    cairo.cairo_arc(cr, radius, radius, radius, math.pi, 3 * math.pi / 2)
    cairo.cairo_close_path(cr)


def render(path: Path, size: int, *, background: str | None, rounded: bool = False,
           mark_width: float = 0.62, handle: str = AUBERGINE, bowl: str = TOMATE,
           smile: str | None = CREME, cut_smile: bool = False) -> None:
    """mark_width = Anteil der Bildbreite, den der Korb (64 Einheiten) einnimmt."""
    opaque = background is not None and not rounded
    surface = cairo.cairo_image_surface_create(FORMAT_RGB24 if opaque else FORMAT_ARGB32, size, size)
    cr = cairo.cairo_create(surface)

    if background is not None:
        if rounded:
            rounded_rect(cr, size, size * 0.23)
            source(cr, background)
            cairo.cairo_fill(cr)
        else:
            source(cr, background)
            cairo.cairo_paint(cr)

    scale = size * mark_width / 64
    cairo.cairo_translate(cr, size / 2, size / 2)
    cairo.cairo_scale(cr, scale, scale)
    cairo.cairo_translate(cr, -MARK_CENTER[0], -MARK_CENTER[1])
    draw_mark(cr, handle, bowl, smile, cut_smile)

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
    render(ios, 1024, background=BUTTER)
    render(expo / "icon.png", 1024, background=BUTTER)

    # Web: abgerundete Kachel fuer Kopfzeile, Favicon und PWA.
    render(web / "brand-mark.png", 512, background=BUTTER, rounded=True, mark_width=0.66)
    render(web / "brand-mark-192.png", 192, background=BUTTER, rounded=True, mark_width=0.66)

    # Expo: Logo in der App, Favicon und Startbild.
    render(expo / "brand-mark.png", 256, background=BUTTER, rounded=True, mark_width=0.66)
    render(expo / "favicon.png", 64, background=BUTTER, rounded=True, mark_width=0.7)
    render(expo / "splash-icon.png", 512, background=None, mark_width=0.9)

    # Android: Vordergrund innerhalb der sicheren Zone (66 %), einfarbige Maske.
    render(expo / "android-icon-foreground.png", 432, background=None, mark_width=0.56)
    render(expo / "android-icon-background.png", 512, background=BUTTER)
    render(expo / "android-icon-monochrome.png", 432, background=None, mark_width=0.56,
           handle="#FFFFFF", bowl="#FFFFFF", smile=None, cut_smile=True)


if __name__ == "__main__":
    main()
