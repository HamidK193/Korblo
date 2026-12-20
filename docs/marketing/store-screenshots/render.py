"""Setzt geprüfte App-Aufnahmen auf die Korblo-Markenfläche."""

import argparse
from io import BytesIO
from pathlib import Path

from cairosvg import svg2png
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
BRAND = REPO / "docs/brand/korblo-wordmark.svg"
FONT = REPO / "web/src/assets/fonts/Fredoka-Bold.ttf"

MOTIFS = (
    ("01-preise", ("Lebensmittelpreise", "vergleichen")),
    ("02-korb", ("Deinen Einkauf als", "Korb vergleichen")),
    ("03-gemeinsam", ("Gemeinsam", "einkaufen")),
)

SOURCES = {
    "iphone": (
        "iphone-kacheln/Kacheln-Angebote-light-2.png",
        "iphone-eckknopf/run1/Korb-Ein-Laden-Teilsumme.png",
        "iphone-gemeinsam/Korb-teilen-Blatt-light.png",
    ),
    "android": (
        "android-angebote-karten/klein-angebote-1.png",
        "android-angebote-karten/klein-korb-1.png",
        None,
    ),
}

FORMATS = {"iphone": (1320, 2868), "android": (1080, 2240)}


def render(source, headline, size):
    width, height = size
    scale = width / 1320

    def px(value):
        return round(value * scale)

    ink = "#2D1B3D"
    canvas = Image.new("RGB", size, "#FFE7A3")
    draw = ImageDraw.Draw(canvas)
    # Der Preisring der Marke bleibt hinter der Aufnahme und außerhalb der Überschrift.
    draw.ellipse(
        (px(1040), px(34), px(1572), px(566)),
        outline="#FFF1DE",
        width=px(43),
    )

    inset = px(98)
    logo = Image.open(BytesIO(svg2png(url=str(BRAND), output_width=px(185))))
    canvas.paste(logo, (inset, px(62)), logo)
    font = ImageFont.truetype(str(FONT), px(109))
    draw.text((inset, px(159)), headline[0], font=font, fill=ink, anchor="lt")
    draw.text((inset, px(275)), headline[1], font=font, fill="#B32E18", anchor="lt")

    # Ganze App-Aufnahme proportional skalieren. Die abgerundete Kontur liegt außerhalb.
    with Image.open(source) as original:
        top = px(405)
        screen = original.convert("RGB")
        screen.thumbnail((width - 2 * inset, height - top - px(46)), Image.Resampling.LANCZOS)
    x = (width - screen.width) // 2
    border = px(9)
    frame = (x - border, top - border, x + screen.width + border - 1, top + screen.height + border - 1)
    shadow = Image.new("L", size)
    ImageDraw.Draw(shadow).rounded_rectangle(
        (frame[0], frame[1] + px(14), frame[2], frame[3] + px(14)),
        radius=px(27),
        fill=88,
    )
    canvas.paste(ink, (0, 0, width, height), shadow.filter(ImageFilter.GaussianBlur(px(23))))
    draw.rounded_rectangle(frame, radius=px(27), fill=ink)
    canvas.paste(screen, (x, top))
    return canvas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("captures", type=Path, help="Pfad zu artifacts/koordination-ux")
    parser.add_argument("output", type=Path, help="Zielordner für die PNGs")
    parser.add_argument("--android-teilen", type=Path, help="Geprüfte Aufnahme des Android-Teilen-Blatts")
    args = parser.parse_args()

    for platform, sources in SOURCES.items():
        directory = args.output / platform
        directory.mkdir(parents=True, exist_ok=True)
        for (name, headline), relative in zip(MOTIFS, sources, strict=True):
            source = args.captures / relative if relative else args.android_teilen
            if source is not None:
                render(source, headline, FORMATS[platform]).save(directory / f"{name}.png", optimize=True)


if __name__ == "__main__":
    main()
