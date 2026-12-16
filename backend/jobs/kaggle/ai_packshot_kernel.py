"""Läuft als Kaggle-Script auf einer Gratis-GPU: erzeugt und prüft KI-Produktbilder (Prototyp).

Wird von `ai_packshots.py` hochgeladen; die Zeile MANIFEST unten wird dabei ersetzt.
Alle Qualitätsregeln stehen hier an einer Stelle:

1. Vorlage wählen (mit "check"): Ein Bild-Text-Modell (Qwen3-VL) prüft die Kandidatenfotos eines
   Artikels der Reihe nach und nimmt das erste, das die Vorderseite der Packung zeigt. Gibt es keins,
   wird der Artikel übersprungen: lieber kein KI-Bild als eine Rückseite. (Auch ein Foto, das bei
   Open Food Facts als „front“ eingetragen ist, kann die Rückseite zeigen.)
2. Erzeugen: FLUX.2 klein macht je Artikel "variants" Fassungen mit verschiedenen Seeds.
   Markenartikel als Bearbeitung der Vorlage, Basics als neutrales Bild ohne Marke und Schrift
   (Basics wahlweise mit Z-Image-Turbo, "model": "zimage-turbo").
3. Prüfen (mit "check"): je Fassung die Schrift abschreiben und mit Vorlage und Produktnamen
   vergleichen (Tippfehler, falsche Menge, Fantasiewörter) und eine Sichtprüfung (gleiche Packung,
   Vorderseite, intakt, nicht verzerrt). Die beste Fassung wird {key}-ki.jpg, das Urteil steht in
   check.json. Nur Bilder mit "ok" dürfen ohne Weiteres veröffentlicht werden.
Mit "source": "input" entfällt 2: geprüft werden die Bilder eines früheren Laufs (kernel_sources).

Sicherheit: Modelle nur aus den offiziellen Hugging-Face-Konten, auf eine feste Revision
gepinnt, nur safetensors (kein Pickle), kein Remote-Code. Python-Pakete mit fester Version.
"""
import gc
import io
import json
import os
import re
import subprocess
import sys
import threading
import time
import traceback
import unicodedata
import urllib.request
from difflib import SequenceMatcher
from pathlib import Path

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

MANIFEST = {}  # wird beim Hochladen ersetzt

PACKAGES = ["diffusers==0.43.0", "transformers==5.24.1", "accelerate==1.16.0"]
# Apache 2.0, kommerziell nutzbar.
MODELS = {
    "flux2-klein-4b": ("black-forest-labs/FLUX.2-klein-4B", "e7b7dc27f91deacad38e78976d1f2b499d76a294"),
    # Nur ohne Vorlage (Basics); Lebensmittel und Verpackungen naturgetreuer als klein-4B.
    "zimage-turbo": ("Tongyi-MAI/Z-Image-Turbo", "f332072aa78be7aecdf3ee76d5c247082da564a6"),
    # 20B, Schrift deutlich besser als klein-4B (Test 16.12.2026). Vom Repo nur Textmodell, VAE und
    # Konfiguration; das Bildmodell kommt quantisiert (QWEN_GGUF) und mit 8-Schritt-LoRA (QWEN_LORA).
    "qwen-edit-2511": ("Qwen/Qwen-Image-Edit-2511", "6f3ccc0b56e431dc6a0c2b2039706d7d26f22cb9"),
}
# Apache 2.0; Q4_K_M passt mit Auslagerung der übrigen Teile auf eine 16-GB-Karte.
QWEN_GGUF = ("unsloth/Qwen-Image-Edit-2511-GGUF", "52838251db242ddd8e8d0118de36c71006d7c397",
             "qwen-image-edit-2511-Q4_K_M.gguf")
QWEN_LORA = ("lightx2v/Qwen-Image-Edit-2511-Lightning", "107d238d68b8387e32843d0b4a2e24ceb0d3ad86",
             "Qwen-Image-Edit-2511-Lightning-8steps-V1.0-bf16.safetensors")
QWEN_PACKAGES = ["gguf==0.19.0", "peft==0.22.0"]
# Schritte und Guidance je Modell (alle destilliert, ohne CFG); nur EDIT_MODELS bearbeiten Vorlagen.
SAMPLING = {"flux2-klein-4b": (4, 1.0), "zimage-turbo": (9, 0.0), "qwen-edit-2511": (8, 1.0)}
EDIT_MODELS = {"flux2-klein-4b", "qwen-edit-2511"}
# Apache 2.0. Auf T4/P100 float32 (kein bf16, fp16 kann bei Qwen überlaufen), sonst bf16.
CHECK_MODEL = ("Qwen/Qwen3-VL-4B-Instruct", "ebb281ec70b05090aa6165b016eac8ec08e71b17")
USER_AGENT = "Korblo-Packshot/0.3 (prototype)"
# Auf Kaggle feste Pfade; auf dem eigenen Rechner setzt local_packshots.py die Umgebungsvariablen.
OUT = Path(os.environ.get("KORBLO_OUT", "/kaggle/working/out"))
TEMP = Path(os.environ.get("KORBLO_TEMP", "/tmp/korblo"))  # Zwischenstände, nicht in der Ausgabe
INPUT = Path(os.environ.get("KORBLO_INPUT", "/kaggle/input"))  # Ausgabe eines früheren Laufs

EDIT_PROMPT = (
    "Create a new studio photograph of the exact retail product shown in the reference. "
    "Use the reference to identify the product and its packaging. Rebuild the scene with a straight-on camera, "
    "soft even light, a seamless light cream background and a faint contact shadow. "
    "Center the whole package with clear margins. Match the package type, proportions, natural orientation "
    "(landscape for a wide box), material, colours and front design. "
    "Preserve the exact brand logo, product name, variety, printed quantity and other legible front lettering. "
    "Keep printed graphics, badges, seals and transparent windows. Never invent or redesign any lettering. "
    "Show only the retail product, without any surrounding objects, advertising or store-applied price stickers."
)
# Lose Ware ohne Etikett im selben Shopfoto-Stil (12.12.2026); das Motiv endet mit Punkt.
BASIC_PROMPT = (
    "Studio product photograph for the product page of a German online supermarket, showing {subject} "
    "The produce is the only thing in the picture and fills most of the frame; behind and under it there "
    "is only an empty, seamless, evenly lit pure white background that fades to white at every edge. "
    "Shot with a 100 mm macro lens at f/11, everything in sharp focus. Soft daylight-balanced light "
    "falls from the upper left: the fronts are bright and even, the sides fall off into soft grey, small "
    "natural highlights sit on the curved surfaces, and a small soft grey contact shadow lies directly "
    "under the produce. Fresh natural colours, real surface texture with small natural irregularities, "
    "clean natural skins, everything ripe and in shop condition."
)
TRANSCRIBE = (
    "Transcribe the most prominent printed words on the product packaging in this image "
    "(brand, product name, variety or flavour, quantity). Write each word exactly as printed, "
    "letter by letter, and keep any spelling mistakes; do not correct, complete or guess words. "
    "Answer only with a JSON list of strings, at most 10 entries."
)
# Zweiter, gründlicherer Blick auf die Vorlage, nur wenn die Schriftprüfung etwas findet: Kleine Aufdrucke
# („glutenfrei“, „Produkt des Jahres“) fehlen in den 10 großen Wörtern und galten sonst als Fantasiewörter.
TRANSCRIBE_ALL = (
    "Transcribe every legible printed word on the front of the product package in this image, including "
    "small claims, badges, seals and slogans. Write each word exactly as printed, letter by letter, and keep "
    "any spelling mistakes; do not correct, complete or guess words. "
    "Answer only with a JSON list of strings, at most 30 entries."
)
FRONT = (
    "Look at the product package in this photo. Is this the FRONT of the package, the side meant to face "
    "the shopper, with the brand or product name printed large? Answer no if it mainly shows the back or a "
    "side panel (ingredients, nutrition table, barcode, mostly small text), if the package is mostly hidden "
    "or cut off, or if there is no package. Answer only yes or no."
)
SAME = (
    "Image 1 is a photo of a product package. Image 2 is meant to be a clean studio photo of exactly this "
    "package, front side. Answer yes only if image 2 shows the same product as image 1, front side, as one "
    "intact package with a normal shape, the label fully printed (not blank), and without melted, warped, "
    "cut-off or duplicated parts and without extra objects. If anything looks odd, answer no. "
    "Answer only yes or no."
)
TEXT_SAME = (
    "Image 1 is the reference package and image 2 is a studio render. Compare the visible front labels. "
    "The brand, product name, variety, quantity, age markers, nutrition ratings and seals must match. "
    "Answer no if a legible label was misspelled, changed, added, omitted, or cut off, or if a number, "
    "rating, or pack size differs. Answer only yes or no."
)
BASIC_LOOK = (
    "Does this image show {subject} as one clean, realistic studio product photo, without warped or melted "
    "shapes, extra objects, or any text or letters? Answer only yes or no."
)
# Basics mit Etikett wie im Laden, aber ohne Marke (Betreiberentscheidung 11.12.2026): nur der vorgegebene Text.
# Fotobeschreibung statt Schlagworte (12.12.2026, nach Kritik des Betreibers „sieht nach KI aus“):
# Shopfoto auf Reinweiß, gerichtetes Licht, Schrift als Teil eines gedruckten Designs. Keine Wörter für
# Studiogeräte (regen37: „softbox“/„bounce card“ wurden als schwarze Rahmen mitgemalt). Nur positive
# Sätze, weil Z-Image-Turbo ohne Guidance läuft (jedes verneinte Wort wirkt wie ein Wunsch).
# Das Motiv beschreibt Packung, Gestaltung, Platz der Etikettzeilen und Blickwinkel und endet mit Punkt.
LABEL_PROMPT = (
    "Studio product photograph for the product page of a German online supermarket, showing {subject} "
    "The pack is the only object in the picture and fills most of the frame; behind and under it there is "
    "only an empty, seamless, evenly lit pure white background that fades to white at every edge. "
    "Shot with a 100 mm macro lens at f/11, everything in sharp focus. "
    "Soft daylight-balanced light falls from the upper left: the main face is bright and even, the sides "
    "fall off into soft grey, a narrow highlight runs along the top edge, and a small soft grey contact "
    "shadow lies directly under the pack. "
    "The packaging has a generic retail design printed in offset ink, and these are the lines of lettering "
    "on it, top to bottom: {label}. "
    "The lettering is printed directly onto the material in a plain sans-serif typeface and bends with every "
    "fold, crease and curve. Each label line appears exactly once, in the place described; all remaining "
    "areas of the packaging are filled with the colour fields, gradients and the printed photograph "
    "described above. Natural colours, real material texture, a few faint creases and slightly soft corners."
)
# Basics mit eingesetzter Schrift (12.12.2026, nach Blindbewertung: das Modell malt ® und Fantasiewörter):
# Das Modell malt Packung und Bildmotiv, die Textfläche bleibt eine leere grüne Fläche. Die echte Schrift
# setzt label_overlay.py danach perspektivisch mit Licht und Falten ein und stellt auf Reinweiß frei.
PANEL_PROMPT = (
    "Studio product photograph for the product page of a German online supermarket, showing {subject} "
    "The pack is the only object in the picture and fills most of the frame; behind and under it there is "
    "only an empty, seamless, evenly lit pure white background that fades to white at every edge. "
    "Shot with a 100 mm macro lens at f/11, everything in sharp focus. "
    "Soft daylight-balanced light falls from the upper left: the main face is bright and even, the sides "
    "fall off into soft grey, a narrow highlight runs along the top edge, and a small soft grey contact "
    "shadow lies directly under the pack. "
    "The packaging is printed in offset ink with plain colour fields, gradients and the printed photograph "
    "described above. The text area is one smooth, empty panel in flat, uniform chroma-key green (#00B140) "
    "with four straight, clean, hard edges, printed on the material itself: it bends with every fold, crease and "
    "curve and catches the same light and shadow as the rest of the pack. The green panel stands alone: the "
    "printed photograph, any spoon, splash, curl or leaf sits clearly beside or below it with a gap of plain "
    "colour in between and never overlaps, touches or cuts into the green panel. The packaging is otherwise completely plain: the "
    "only printed elements are the colour fields, the photograph and the green panel. The side faces, the "
    "back, the top, the lid edge and any tab carry no writing at all: no small print, no lines of text, no "
    "barcode, no logo, no symbols. "
    "Natural colours, real material texture, a few faint creases and slightly soft corners."
)
PANEL_LOOK = (
    "Does this image show {subject} as one clean, realistic studio product photo of a closed retail package, "
    "without warped or melted shapes and without extra objects? Answer only yes or no."
)
LABEL_LOOK = (
    "Does this image show {subject} as one clean, realistic studio product photo of a closed retail package, "
    "without warped or melted shapes and without extra objects? Answer only yes or no."
)


def green_share(image) -> float:
    """Anteil der Pixel in Chroma-Grün (Grün deutlich über Rot und Blau)."""
    import numpy as np

    a = np.asarray(image.convert("RGB").resize((256, 256))).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return float(((g > 90) & (g > r + 50) & (g > b + 30)).mean())


def panel_check(image, words: list[str]) -> list[str]:
    """Panel-Bild: keine Schrift außerhalb der Fläche, und die grüne Fläche ist da (mind. 3 % des Bildes)."""
    issues = [f"Schrift auf der Packung: {' '.join(words)[:60]}"] if words else []
    if green_share(image) < 0.03:
        issues.append("keine grüne Textfläche")
    return issues


def label_text(label: list[str]) -> str:
    """Zeilen einzeln benannt; mit Kommas dazwischen schrieb das Modell die Kommas mit („Naturjoghurt,“)."""
    return "; ".join(f'line {number}: "{line}"' for number, line in enumerate(label, 1))


def label_check(words: list[str], label: list[str]) -> list[str]:
    """Fehler der Schrift auf einem Basic mit Etikett: fehlende Wörter des Soll-Texts und fremde Wörter."""
    found = tokens(words)
    missing = [word for word in token_list(label) if not word.isdigit() and word not in found]
    typos, unknown = verdict(words, label, label)
    # Satzzeichen und Zeichen, die nicht im Soll-Text stehen („250 g.“, „Naturjoghurt,“, ®).
    allowed = {char for line in label for char in line if not char.isalnum() and not char.isspace()}
    stray = sorted({char for word in words for char in str(word) if not char.isalnum() and not char.isspace()} - allowed)
    # Großbuchstaben mitten im Wort („VollMilch“, regen37); ganz in Großbuchstaben ist erlaubt.
    expected = {word.casefold(): word for line in label for word in re.findall(r"\w+", line)}
    case = sorted({word for value in words for word in re.findall(r"\w+", str(value))
                   if word.casefold() in expected and word != expected[word.casefold()] and not word.isupper()
                   and word[1:] != expected[word.casefold()][1:]})
    return [*(f"fehlt: {word}" for word in missing), *typos, *(f"fremd: {word}" for word in unknown),
            *(f"Zeichen: {char}" for char in stray), *(f"Schreibweise: {word}" for word in case)]


# ---------------------------------------------------------------- Textregeln (auch für chat_review.py)

# Akzente zählen nicht als Fehler („caffe“ = „caffè“); Umlaute schon („Kävina“ ≠ „Karina“).
ACCENTS = str.maketrans("àáâãéèêëíìîïóòôõúùûñç", "aaaaeeeeiiiioooouuunc")
QUANTITY = re.compile(r"^\d+(?:[.,]\d+)?(?:g|kg|ml|cl|l)$")


def token_list(values) -> list[str]:
    """Wörter in Reihenfolge: Kleinbuchstaben, ohne Satzzeichen und Akzente, Umlaute bleiben."""
    found = []
    for value in values:
        text = unicodedata.normalize("NFC", str(value)).casefold().translate(ACCENTS)
        found += re.findall(r"[0-9a-zäöüß]+", text)
    return found


def tokens(values) -> set[str]:
    """Bekannte Wörter, dazu je 2–3 benachbarte zusammengeschrieben („la brique“ → „labrique“)."""
    words = token_list(values)
    found = set(words)
    for size in (2, 3):
        found.update("".join(words[start:start + size]) for start in range(len(words) - size + 1))
    return found


def quantities(values) -> set[str]:
    """Mengenangaben wie „500ml“, „1,5 l“ oder „175“ „g“ (Zahl und Einheit getrennt abgeschrieben)."""
    text = " ".join(str(value) for value in values).casefold()
    return {number.replace(",", ".") + unit
            for number, unit in re.findall(r"(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(kg|ml|cl|g|l)(?![a-zäöü])", text)}


def verdict(ki: list[str], before: list[str], name) -> tuple[list[str], list[str]]:
    """(Verdacht, unbekannte Wörter) auf dem KI-Bild. name: Produktname oder Liste von Namen.

    Verdacht: ein Wort, das einem bekannten Wort ähnelt, ohne ihm zu gleichen („almigurt“, „chef“
    statt „chip“); eine Mengenangabe, die weder auf der Vorlage noch im Namen steht („85g“ statt
    „175 g“); keine lesbare Schrift auf KI-Bild oder Vorlage (eine Markenpackung hat immer Schrift,
    sonst ist nichts nachprüfbar); zwei oder mehr Fantasiewörter ohne jedes Gegenstück
    („Murocall Keramtbec“) oder drei unbekannte Wörter.
    Kein Verdacht: Leerzeichen und Akzente („LaBrique“, „CAFFE“) und Einzahl/Mehrzahl („olive“).
    """
    names = [name] if isinstance(name, str) else [value for value in name if value]
    known = tokens(before) | tokens(names)
    # Getrennt geschrieben, was bekannt zusammensteht („La Brique“ auf dem KI-Bild, „LaBrique“ im Original).
    ki_words, split_ok = token_list(ki), set()
    for size in (2, 3):
        for start in range(len(ki_words) - size + 1):
            if "".join(ki_words[start:start + size]) in known:
                split_ok.update(ki_words[start:start + size])
    typos, unknown = [], []
    if not ki:
        return ["keine Schrift erkannt"], []
    if not before:
        return ["Schrift der Vorlage nicht lesbar"], []
    known_amounts = quantities(before) | quantities(names)
    typos += sorted(f"Menge {amount}" for amount in quantities(ki) - known_amounts if known_amounts)
    # Nur längere Wörter: kurze Silben, Zahlen und Einheiten liest das Modell oft unterschiedlich.
    for word in sorted(set(ki_words)):
        if len(word) < 4 or word.isdigit() or word in known or word in split_ok or QUANTITY.match(word):
            continue
        if any(other in known for other in (word + "s", word + "n", word + "e", word[:-1])):
            continue
        close = max((SequenceMatcher(None, word, other).ratio() for other in known), default=0)
        (typos if close >= 0.5 else unknown).append(word)
    invented = [word for word in unknown if len(word) >= 5 and not any(char.isdigit() for char in word)]
    if (len(invented) >= 2 or len(unknown) >= 3) and len(token_list(before)) >= 3:
        typos.append("Fantasiewörter: " + ", ".join((invented or unknown)[:3]))
    return typos, unknown


STAMP = re.compile(r"\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\d+[,.]\d{2}\s?€|€\s?\d+[,.]\d{2}|€\s?/\s?kg"
                   r"|\bL\s?\d{4,}\b|\b\d{1,2}:\d{2}\b", re.I)


def stamps(words) -> list[str]:
    """Aufgedruckte Daten, Uhrzeiten, Chargennummern und Preise (Stempel oder Aufkleber) im KI-Bild."""
    return STAMP.findall(" ".join(map(str, words)))


def parse_words(text: str) -> list[str]:
    """Antwort des Modells als Wortliste: JSON, sonst Python-Liste, sonst Wörter in Anführungszeichen
    (auch abgeschnittene Listen und einfache oder typografische Anführungszeichen), sonst Zeilen."""
    import ast

    match = re.search(r"\[.*\]", text, re.S)
    words = None
    for parse in (json.loads, ast.literal_eval):
        if match and words is None:
            try:
                value = parse(match.group(0))
                words = value if isinstance(value, list) else None
            except (ValueError, SyntaxError):
                words = None
    if words is None:
        words = re.findall(r'"([^"]+)"', text) or re.findall(r"[“‚‘']([^”’'\n]+)[”’']", text)
    if not words:
        body = re.sub(r"```\w*|[\[\]]", "", text)
        words = [line.strip(" -*•,") for line in body.splitlines() if line.strip(" -*•,")]
    return [str(word).strip() for word in words if str(word).strip()][:10]


# ---------------------------------------------------------------- Modelle

def install() -> None:
    extra = QWEN_PACKAGES if str(MANIFEST.get("model", "")).startswith("qwen") else []
    subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", *PACKAGES,
                    *extra], check=True)


def fetch(url: str, max_side: int):
    from PIL import Image, ImageOps

    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected -- feste https-URL aus der Konfiguration, keine Nutzereingabe
    with urllib.request.urlopen(request, timeout=60) as response:
        image = Image.open(io.BytesIO(response.read()))
    image = ImageOps.exif_transpose(image)
    if "A" in image.getbands() or "transparency" in image.info:
        image = image.convert("RGBA")
        background = Image.new("RGBA", image.size, "white")
        image = Image.alpha_composite(background, image)
    image = image.convert("RGB")
    if max(image.size) < max_side:  # kleine Vorlagen mit Lanczos vergrößern (erfindet keine Buchstaben)
        scale = max_side / max(image.size)
        image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    image.thumbnail((max_side, max_side))
    return image


def free_gpu() -> None:
    import torch

    gc.collect()
    torch.cuda.empty_cache()


class Checker:
    """Qwen3-VL: Schrift abschreiben und Ja/Nein-Fragen zu Bildern."""

    def __init__(self) -> None:
        import torch
        from transformers import AutoModelForImageTextToText, AutoProcessor

        repo, revision = CHECK_MODEL
        self.processor = AutoProcessor.from_pretrained(repo, revision=revision)
        dtype = torch.bfloat16 if torch.cuda.get_device_capability(0)[0] >= 8 else torch.float32
        self.model = AutoModelForImageTextToText.from_pretrained(
            repo, revision=revision, torch_dtype=dtype, use_safetensors=True,
            device_map="balanced" if torch.cuda.device_count() > 1 else "auto")
        self.model.eval()

    def ask(self, images: list, text: str, max_new_tokens: int, side: int = 896) -> str:
        import torch

        content = []
        for image in images:
            small = image.copy()
            small.thumbnail((side, side))
            content.append({"type": "image", "image": small})
        content.append({"type": "text", "text": text})
        inputs = self.processor.apply_chat_template([{"role": "user", "content": content}], tokenize=True,
                                                    add_generation_prompt=True, return_dict=True,
                                                    return_tensors="pt").to(self.model.device)
        with torch.inference_mode():
            generated = self.model.generate(**inputs, max_new_tokens=max_new_tokens, do_sample=False)
        return self.processor.batch_decode(generated[:, inputs["input_ids"].shape[1]:], skip_special_tokens=True)[0]

    def yes(self, images: list, question: str) -> bool:
        side = 896 if len(images) == 1 else 640
        return self.ask(images, question, 4, side).strip().casefold().startswith("yes")

    def transcribe(self, image, thorough: bool = False) -> list[str]:
        return parse_words(self.ask([image], TRANSCRIBE_ALL if thorough else TRANSCRIBE, 300 if thorough else 120))

    def close(self) -> None:
        del self.model, self.processor
        free_gpu()


def load_generator(model_key: str):
    import torch

    repo, revision = MODELS[model_key]
    # T4/P100 rechnen bf16 nur emuliert und fallen dann auf speicherhungrige Attention zurück.
    # Z-Image läuft in fp16 über (Kaggle 12.12.2026: alle Bilder schwarz), deshalb dort trotzdem bf16.
    modern = torch.cuda.get_device_capability(0)[0] >= 8
    dtype = torch.bfloat16 if modern or model_key.startswith("zimage") else torch.float16
    global GEN_PX  # emuliertes bf16 braucht speicherhungrige Attention: 1024 px passt dort nicht (OOM)
    native_size = 1024 if modern or dtype == torch.float16 else 768
    GEN_PX = min(native_size, MANIFEST.get("max_image_size", native_size))
    vram = torch.cuda.get_device_properties(0).total_memory / 2**30
    gpus = torch.cuda.device_count()
    if model_key.startswith("qwen"):
        return load_qwen(repo, revision, vram)
    from diffusers import Flux2KleinPipeline, ZImagePipeline

    pipeline = ZImagePipeline if model_key.startswith("zimage") else Flux2KleinPipeline
    options = {"revision": revision, "torch_dtype": dtype, "use_safetensors": True}
    if vram >= 22:
        pipe, placement = pipeline.from_pretrained(repo, **options).to("cuda"), "cuda"
    elif gpus >= 2:  # Kaggle T4 x2: Textmodell und Bildmodell auf je eine Karte (Lauf v5: 26 s pro Bild)
        pipe, placement = pipeline.from_pretrained(repo, device_map="balanced", **options), "balanced"
    else:  # eine 16-GB-Karte: Modellteile nacheinander auf die GPU
        pipe, placement = pipeline.from_pretrained(repo, **options), "offload"
        pipe.enable_model_cpu_offload()
    if hasattr(pipe, "vae") and hasattr(pipe.vae, "enable_tiling"):
        pipe.vae.enable_tiling()
    pipe.set_progress_bar_config(disable=True)
    device = {"gpu": torch.cuda.get_device_name(0), "gpus": gpus, "vram_gb": round(vram), "dtype": str(dtype),
              "placement": placement, "reference_px": 1024 if vram >= 22 or gpus >= 2 else 768,
              "image_px": GEN_PX}
    print("GPU", json.dumps(device), flush=True)
    return pipe, device


def qwen_base(repo: str, revision: str) -> str:
    from huggingface_hub import snapshot_download

    return snapshot_download(repo, revision=revision,
                             ignore_patterns=["transformer/*.safetensors", "*.md", "*.png", "*.jpg"])


def qwen_embeds(items: list[dict]) -> None:
    """Qwen auf 16-GB-Karten, Schritt 1: Textmodell (7B, fp8) rechnet die Eingaben aller Artikel vorab
    und wird danach entladen. Zusammen mit dem Bildmodell passte es nicht in 31 GB Arbeitsspeicher
    (PC 16.12.2026: 37 GB belegt, Auslagerung, 14 min je Artikel)."""
    import torch
    from diffusers import QwenImageEditPlusPipeline
    from diffusers.hooks import apply_layerwise_casting
    from diffusers.pipelines.qwenimage import pipeline_qwenimage_edit_plus as edit_plus
    from PIL import Image

    repo, revision = MODELS[MANIFEST["model"]]
    pipe = QwenImageEditPlusPipeline.from_pretrained(qwen_base(repo, revision), transformer=None,
                                                     torch_dtype=torch.bfloat16)
    apply_layerwise_casting(pipe.text_encoder, storage_dtype=torch.float8_e4m3fn, compute_dtype=torch.bfloat16)
    pipe.text_encoder.to("cuda")
    for item in items:
        if "_ref" not in item:
            continue
        reference = Image.open(item["_ref"]).convert("RGB")
        width, height = edit_plus.calculate_dimensions(edit_plus.CONDITION_IMAGE_SIZE,
                                                       reference.width / reference.height)
        condition = pipe.image_processor.resize(reference, height, width)
        with torch.inference_mode():
            embeds, mask = pipe._get_qwen_prompt_embeds(build_prompt(item, True), [condition],
                                                        device="cuda", dtype=torch.bfloat16)
        item["_embeds"] = (embeds.cpu(), mask.cpu())  # encode_prompt im Aufruf macht volle Maske zu None
    del pipe
    free_gpu()


def load_qwen(repo: str, revision: str, vram: float):
    """Qwen-Image-Edit: Bildmodell als GGUF Q4_K_M (~13 GB) mit Lightning-LoRA (8 Schritte, ohne CFG).
    Unter 40 GB hat qwen_embeds die Texteingaben schon gerechnet: dann lädt nur das Bildmodell und bleibt
    auf der GPU. Darüber liegt alles zusammen auf der GPU."""
    import torch
    from diffusers import GGUFQuantizationConfig, QwenImageEditPlusPipeline, QwenImageTransformer2DModel
    from huggingface_hub import hf_hub_download

    global GEN_PX
    GEN_PX = min(1024, MANIFEST.get("max_image_size", 1024))
    base = qwen_base(repo, revision)
    gguf = hf_hub_download(QWEN_GGUF[0], QWEN_GGUF[2], revision=QWEN_GGUF[1])
    lora = hf_hub_download(QWEN_LORA[0], QWEN_LORA[2], revision=QWEN_LORA[1])
    transformer = QwenImageTransformer2DModel.from_single_file(
        gguf, quantization_config=GGUFQuantizationConfig(compute_dtype=torch.bfloat16),
        torch_dtype=torch.bfloat16, config=base, subfolder="transformer")
    two_step = vram < 40
    extra = {"text_encoder": None} if two_step else {}
    pipe = QwenImageEditPlusPipeline.from_pretrained(base, transformer=transformer, torch_dtype=torch.bfloat16,
                                                     **extra)
    pipe.load_lora_weights(lora)
    try:
        pipe, placement = pipe.to("cuda"), "cuda"
    except torch.cuda.OutOfMemoryError:  # passt nicht: Teile nacheinander auf die GPU
        free_gpu()
        pipe.to("cpu")
        pipe.enable_model_cpu_offload()
        placement = "offload"
    if hasattr(pipe.vae, "enable_tiling"):
        pipe.vae.enable_tiling()
    pipe.set_progress_bar_config(disable=True)
    device = {"gpu": torch.cuda.get_device_name(0), "vram_gb": round(vram), "dtype": "bf16",
              "transformer": "gguf-q4_k_m", "text_encoder": "vorab fp8" if two_step else "bf16",
              "placement": placement, "image_px": GEN_PX}
    print("GPU", json.dumps(device), flush=True)
    return pipe, device


GEN_PX = 1024  # Kantenlänge der erzeugten Bilder, load_generator setzt sie je nach GPU


def build_prompt(item: dict, with_reference: bool) -> str:
    if with_reference:
        prompt = EDIT_PROMPT
        if item.get("name"):
            prompt = (f"{prompt} Catalog identification: {item['name']}. "
                      "Use this to identify the package; print only the lettering actually on it.")
    elif item.get("panel"):
        prompt = PANEL_PROMPT.format(subject=item["subject"].rstrip().rstrip(".") + ".")
    elif item.get("label"):
        subject = item["subject"].rstrip().rstrip(".") + "."  # Motiv als eigener Satz
        prompt = LABEL_PROMPT.format(subject=subject, label=label_text(item["label"]))
    else:
        prompt = BASIC_PROMPT.format(subject=item["subject"].rstrip().rstrip(".") + ".")
    if with_reference and item.get("hint"):  # z. B. Glas statt nur Etikett, wenn das Foto zu eng ist
        prompt = f"{prompt} {item['hint']}"
    return prompt


def generate(pipe, item: dict, reference, seed: int):
    model = MANIFEST.get("model", "flux2-klein-4b")
    if reference is not None and model not in EDIT_MODELS:
        raise ValueError(f"{model} bearbeitet keine Vorlagen (nur Basics)")
    import torch

    generator = torch.Generator("cpu").manual_seed(seed)
    prompt = build_prompt(item, reference is not None)
    steps, guidance = SAMPLING[model]
    options = {"prompt": prompt, "height": GEN_PX, "width": GEN_PX, "guidance_scale": guidance,
               "num_inference_steps": steps, "generator": generator}
    if reference is not None:
        from PIL import Image, ImageOps

        # FLUX verlangt mindestens 64 Pixel je Kante, auch bei schmalen Flaschenfotos.
        width, height = reference.size
        if min(width, height) < 64:
            reference = ImageOps.pad(reference, (max(width, 64), max(height, 64)),
                                     method=Image.Resampling.LANCZOS, color="white")
        options["image"] = [reference]
    if model.startswith("zimage"):  # lange Fotobeschreibungen (~450 Token) nicht abschneiden
        options["max_sequence_length"] = 1024
    if model.startswith("qwen"):  # ohne Guidance-Einbettung; ohne negative_prompt auch kein CFG (Lightning)
        options.pop("guidance_scale")
        if "_embeds" in item:  # Texteingaben aus qwen_embeds
            embeds, mask = item["_embeds"]
            del options["prompt"]
            options["prompt_embeds"] = embeds.to("cuda")
            options["prompt_embeds_mask"] = mask.to("cuda")
    with torch.inference_mode():
        image = pipe(**options).images[0]
    if max(high for _, high in image.getextrema()) < 8:
        raise ValueError("Bild ist schwarz (numerischer Überlauf in fp16)")
    return image


# ---------------------------------------------------------------- Ablauf

def item_names(item: dict) -> list[str]:
    return [value for value in [item.get("name"), *(item.get("names") or []),
                                (MANIFEST.get("names") or {}).get(item["key"])] if value]


def input_items() -> list[dict]:
    """Bilder eines früheren Laufs (als kernel_source eingebunden) zum Prüfen."""
    report_path = next(INPUT.rglob("report.json"))
    folder = report_path.parent
    manifest_path = folder / "manifest.json"
    original_items = {}
    if manifest_path.exists():
        original_items = {item["key"]: item for item in json.loads(manifest_path.read_text()).get("items", [])}
    items = []
    only = set(MANIFEST.get("keys") or [])
    for entry in json.loads(report_path.read_text())["items"]:
        key = entry["key"]
        if entry.get("error") or not (folder / f"{key}-ki.jpg").exists() or (only and key not in only):
            continue
        item = {"key": key, "kind": entry["kind"], "name": entry.get("name"),
                "_variants": [folder / f"{key}-ki.jpg"]}
        if entry["kind"] == "basic":
            original = original_items.get(key, {})
            item["subject"] = original.get("subject") or (MANIFEST.get("subjects") or {}).get(key) or entry.get("name") or key
            for field in ("label", "panel"):
                if original.get(field):
                    item[field] = original[field]
        elif (folder / f"{key}-vorher.jpg").exists():
            item["_ref"] = folder / f"{key}-vorher.jpg"
        else:
            continue
        items.append(item)
    print(f"{len(items)} Bilder aus {folder}", flush=True)
    return items


def main() -> None:
    from_input = MANIFEST.get("source") == "input"
    use_check = bool(MANIFEST.get("check")) or from_input
    variants = 1 if from_input else max(1, int(MANIFEST.get("variants", 1)))
    OUT.mkdir(parents=True, exist_ok=True)
    TEMP.mkdir(parents=True, exist_ok=True)
    started_all = time.monotonic()
    # Kaggle bricht nach 12 h ab und verwirft dann die Ausgabe: deshalb höchstens 11,5 h.
    budget = min(float(MANIFEST.get("budget_minutes", 45)), 690) * 60
    report = {"model": MANIFEST.get("model"), "stages": {}, "items": [], "variants": variants,
              "check": use_check, "source": MANIFEST.get("source")}
    checks: dict[str, dict] = {}
    items = input_items() if from_input else MANIFEST["items"]

    def save() -> None:
        (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
        if use_check:
            (OUT / "check.json").write_text(json.dumps(checks, ensure_ascii=False, indent=1))
        if not from_input:  # Vorlage-Fotos für die Freigabe (gewählte Vorderseite)
            (OUT / "manifest.json").write_text(json.dumps(
                {**MANIFEST, "items": [{k: v for k, v in item.items() if not k.startswith("_")} for item in items]},
                ensure_ascii=False))

    def stage(name: str) -> None:
        report["stages"][name] = round(time.monotonic() - started_all, 1)
        print("Stufe", name, report["stages"][name], "s", flush=True)
        save()

    def stop_after_budget() -> None:  # Lauf endet sicher, damit Protokoll und Bilder ankommen
        report["stopped"] = "Zeitbudget erreicht"
        save()
        print("Zeitbudget erreicht, Lauf wird beendet", flush=True)
        os._exit(0)

    watchdog = threading.Timer(budget + 120, stop_after_budget)
    watchdog.daemon = True
    watchdog.start()
    save()
    install()
    stage("install")
    from PIL import Image

    entries = {item["key"]: {"key": item["key"], "kind": item["kind"], "name": item.get("name")} for item in items}
    report["items"] = list(entries.values())

    # 1. Vorlage: erstes Kandidatenfoto, das die Vorderseite zeigt.
    if not from_input and any(item["kind"] == "artikel" for item in items):
        checker = Checker() if use_check else None
        stage("pruefmodell_geladen" if checker else "ohne_pruefung")
        for item in items:
            if item["kind"] != "artikel":
                continue
            entry = entries[item["key"]]
            candidates = list(dict.fromkeys([*(item.get("photo_candidates") or []), item.get("photo_url")]))
            for url in [value for value in candidates if value][:4]:
                try:
                    photo = fetch(url, 1024)
                except Exception as error:  # noqa: BLE001 - Foto nicht ladbar: nächstes
                    entry.setdefault("fotos", []).append(f"{url}: {type(error).__name__}")
                    continue
                if checker and not checker.yes([photo], FRONT):
                    entry.setdefault("fotos", []).append(f"{url}: keine Vorderseite")
                    continue
                path = TEMP / f"{item['key']}-ref.png"
                photo.save(path)
                item["_ref"], item["photo_url"] = path, url
                thumb = photo.copy()
                thumb.thumbnail((512, 512))
                thumb.save(OUT / f"{item['key']}-vorher.jpg", quality=80)
                if checker:
                    item["_before"] = checker.transcribe(photo)
                break
            if "_ref" not in item:
                entry["error"] = "kein Foto der Vorderseite"
            print(json.dumps(entry, ensure_ascii=False)[:300], flush=True)
        if checker:
            checker.close()
        stage("vorlagen")

    # 2. Erzeugen: mehrere Fassungen, die erste sofort als Ergebnis (falls die Prüfung nicht mehr drankommt).
    if not from_input:
        import torch

        todo = [item for item in items if item["kind"] == "basic" or "_ref" in item]
        if MANIFEST["model"].startswith("qwen") and torch.cuda.get_device_properties(0).total_memory < 40 * 2**30:
            qwen_embeds(todo)
            stage("texteingaben")
        pipe, device = load_generator(MANIFEST["model"])
        report["device"] = device
        stage("bildmodell_geladen")
        # Zeit für die Prüfung zurückhalten: etwa 15 s je Fassung plus Laden.
        deadline = budget - ((len(todo) * variants * 15 + 300) if use_check else 0)
        failures = 0
        for index, item in enumerate(todo):
            if time.monotonic() - started_all > deadline:
                report["stopped"] = f"Zeitbudget nach {index} Artikeln erreicht"
                break
            entry, started = entries[item["key"]], time.monotonic()
            reference = Image.open(item["_ref"]).convert("RGB") if "_ref" in item else None
            item["_variants"] = []
            for variant in range(variants):
                seed = 1000 + index * 10 + variant
                try:
                    try:  # größere Vorlage = sauberere Schrift; bei Speichermangel kleinere Vorlage
                        image = generate(pipe, item, reference, seed)
                    except torch.cuda.OutOfMemoryError:
                        if reference is None or max(reference.size) <= 768:
                            raise
                        free_gpu()
                        reference.thumbnail((768, 768))
                        image = generate(pipe, item, reference, seed)
                    path = TEMP / f"{item['key']}-v{variant + 1}.jpg"
                    image.save(path, quality=92)
                    item["_variants"].append(path)
                    if MANIFEST.get("keep_variants"):  # alle Fassungen für die Blindbewertung (Basics)
                        (OUT / "varianten").mkdir(exist_ok=True)
                        image.save(OUT / "varianten" / path.name, quality=92)
                    if variant == 0:
                        image.save(OUT / f"{item['key']}-ki.jpg", quality=90)
                    failures = 0
                except Exception as error:  # noqa: BLE001 - eine Fassung darf scheitern
                    entry.setdefault("fehler", []).append(f"{type(error).__name__}: {error}"[:200])
                    traceback.print_exc()
                    free_gpu()
                    if not isinstance(error, OSError):
                        failures += 1
            if not item["_variants"]:
                entry["error"] = "; ".join(entry.get("fehler", []))[:300] or "kein Bild"
            entry["seconds"] = round(time.monotonic() - started, 1)
            if index == 0 and torch.cuda.is_available():  # Speicherbedarf: passt das Modell ohne Überlauf?
                entry["gpu_gb"] = {"belegt": round(torch.cuda.memory_allocated() / 2**30, 1),
                                   "spitze": round(torch.cuda.max_memory_allocated() / 2**30, 1),
                                   "reserviert": round(torch.cuda.max_memory_reserved() / 2**30, 1)}
            print(json.dumps(entry, ensure_ascii=False)[:300], flush=True)
            if index % 10 == 0:
                save()
            if failures >= 8:  # GPU in schlechtem Zustand: lieber beenden als Stunden verschwenden
                report["stopped"] = f"{failures} Fehler hintereinander"
                break
        del pipe
        free_gpu()
        stage("erzeugt")

    # 3. Prüfen: beste Fassung wählen (Sichtprüfung vor Schrift), Urteil in check.json.
    if use_check:
        checker = Checker()
        stage("pruefmodell_geladen_2")
        for index, item in enumerate(item for item in items if item.get("_variants")):
            if time.monotonic() - started_all > budget:
                report["stopped"] = f"Zeitbudget nach {index} Prüfungen erreicht"
                break
            key = item["key"]
            try:
                reference = Image.open(item["_ref"]).convert("RGB") if "_ref" in item else None
                image_issues = []
                if from_input and reference is not None and not checker.yes([reference], FRONT):
                    image_issues.append("Vorlage ist keine Vorderseite")
                before = item.get("_before")
                if reference is not None and before is None:
                    before = checker.transcribe(reference)
                before_more = None  # gründliche Abschrift der Vorlage, erst bei Verdacht
                results = []
                for number, path in enumerate(item["_variants"], 1):
                    image = Image.open(path).convert("RGB")
                    if reference is None and item.get("panel"):  # grüne Fläche statt Schrift
                        looks_right = checker.yes([image], PANEL_LOOK.format(subject=item.get("subject") or ""))
                        words = checker.transcribe(image, thorough=True)
                        typos, unknown = panel_check(image, words), []
                    elif reference is None and item.get("label"):  # Basic mit Etikett: Soll-Text genau prüfen
                        looks_right = checker.yes([image], LABEL_LOOK.format(subject=item.get("subject") or ""))
                        words = checker.transcribe(image, thorough=True)
                        typos, unknown = label_check(words, item["label"]), []
                    elif reference is None:  # Basic: keine Schrift, nur Sichtprüfung
                        looks_right = checker.yes([image], BASIC_LOOK.format(subject=item.get("subject") or ""))
                        words, typos, unknown = [], [], []
                    else:
                        looks_right = checker.yes([reference, image], SAME)
                        words = checker.transcribe(image)
                        typos, unknown = verdict(words, before or [], item_names(item))
                        if typos or unknown:  # Verdacht: steht das Wort klein auf der Vorlage?
                            if before_more is None:
                                before_more = checker.transcribe(reference, thorough=True)
                            typos, unknown = verdict(words, [*(before or []), *before_more], item_names(item))
                        if not checker.yes([reference, image], TEXT_SAME):  # Bildvergleich der Schrift
                            typos = ["Schrift weicht ab (Bildvergleich)", *typos]
                        if stamps(words):  # Datum, Charge oder Preis gehören nicht ins Bild
                            typos = [f"Stempel oder Preis: {' '.join(stamps(words))[:60]}", *typos]
                    results.append({"variante": number, "sicht_ok": looks_right, "tippfehler": typos,
                                    "unbekannt": unknown, "ki": words})
                best = min(results, key=lambda r: (not r["sicht_ok"], len(r["tippfehler"]), len(r["unbekannt"])))
                if not from_input and len(item["_variants"]) > 1:
                    Image.open(item["_variants"][best["variante"] - 1]).save(OUT / f"{key}-ki.jpg", quality=90)
                issues = image_issues + ([] if best["sicht_ok"] else ["Bild weicht ab oder ist verzerrt"])
                checks[key] = {"ok": not issues and not best["tippfehler"], "bild": issues,
                               "tippfehler": best["tippfehler"], "unbekannt": best["unbekannt"], "ki": best["ki"],
                               "vorher": before or [], "vorher_mehr": before_more or [],
                               "variante": best["variante"],
                               "varianten": [{k: r[k] for k in ("variante", "sicht_ok", "tippfehler")} for r in results]}
            except Exception as error:  # noqa: BLE001 - eine Prüfung darf scheitern
                traceback.print_exc()
                checks[key] = {"ok": False, "fehler": f"{type(error).__name__}: {error}"[:200]}
            if index % 10 == 0:
                print(index, key, json.dumps(checks[key], ensure_ascii=False)[:300], flush=True)
                save()
        checker.close()
        stage("geprueft")
        print("fertig:", len(checks), "geprüft,", sum(1 for value in checks.values() if value.get("ok")), "ok",
              flush=True)
    save()


if __name__ == "__main__":
    main()
