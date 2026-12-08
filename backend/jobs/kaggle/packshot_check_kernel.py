"""Prüft KI-Packshots auf Schreibfehler (Kaggle-Script auf einer Gratis-GPU, Prototyp).

Liest die Ausgabe des Erzeuger-Kernels (als kernel_source eingebunden). Ein offenes
Bild-Text-Modell schreibt auf der Vorlage und auf dem KI-Bild die gut sichtbaren Wörter ab,
buchstabengetreu und ohne Korrektur. Ein Wort auf dem KI-Bild, das einem Wort der Vorlage oder
des Produktnamens ähnelt, aber nicht gleicht („Almigurt“ statt „Almighurt“), ist ein
Tippfehler-Verdacht; Wörter ganz ohne Gegenstück stehen nur als Hinweis dabei (das Modell
liest auf schrägen Kundenfotos nicht alles). Das ersetzt keine Freigabe durch einen Menschen,
es sortiert nur: verdächtige Bilder zuerst.

Ergebnis: /kaggle/working/check.json  {key: {"ok", "tippfehler", "unbekannt", "ki", "vorher"}}

Sicherheit: Modell nur aus dem offiziellen Hugging-Face-Konto, feste Revision, nur
safetensors, kein Remote-Code. Pakete mit fester Version von PyPI.
"""
import json
import os
import re
import subprocess
import sys
import threading
import time
import traceback
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

CONFIG = {}  # wird beim Hochladen ersetzt

PACKAGES = ["transformers==5.24.1", "accelerate==1.16.0"]
# Apache 2.0. float32, weil T4/P100 kein bf16 können und fp16 bei Qwen überlaufen kann.
MODEL = ("Qwen/Qwen3-VL-4B-Instruct", "ebb281ec70b05090aa6165b016eac8ec08e71b17")
OUT = Path("/kaggle/working")
PROMPT = (
    "Transcribe the most prominent printed words on the product packaging in this image "
    "(brand, product name, variety or flavour, quantity). Write each word exactly as printed, "
    "letter by letter, and keep any spelling mistakes; do not correct, complete or guess words. "
    "Answer only with a JSON list of strings, at most 10 entries."
)


def install() -> None:
    subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", *PACKAGES],
                   check=True)


def load():
    import torch
    from transformers import AutoModelForImageTextToText, AutoProcessor

    repo, revision = MODEL
    processor = AutoProcessor.from_pretrained(repo, revision=revision)  # Bildgröße begrenzt transcribe()
    model = AutoModelForImageTextToText.from_pretrained(
        repo, revision=revision, torch_dtype=torch.float32, use_safetensors=True,
        device_map="balanced" if torch.cuda.device_count() > 1 else "auto")
    model.eval()
    return processor, model


def transcribe(processor, model, path: Path) -> list[str]:
    import torch
    from PIL import Image

    image = Image.open(path).convert("RGB")
    image.thumbnail((896, 896))
    messages = [{"role": "user", "content": [{"type": "image", "image": image}, {"type": "text", "text": PROMPT}]}]
    inputs = processor.apply_chat_template(messages, tokenize=True, add_generation_prompt=True,
                                           return_dict=True, return_tensors="pt").to(model.device)
    with torch.inference_mode():
        generated = model.generate(**inputs, max_new_tokens=80, do_sample=False)
    text = processor.batch_decode(generated[:, inputs["input_ids"].shape[1]:], skip_special_tokens=True)[0]
    match = re.search(r"\[.*\]", text, re.S)
    try:
        words = json.loads(match.group(0)) if match else []
    except json.JSONDecodeError:
        words = re.findall(r'"([^"]+)"', text)
    return [str(word).strip() for word in words if str(word).strip()][:10]


# Akzente zählen nicht als Fehler („caffe“ = „caffè“); Umlaute schon („Kävina“ ≠ „Karina“).
ACCENTS = str.maketrans("àáâãéèêëíìîïóòôõúùûñç", "aaaaeeeeiiiioooouuunc")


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


QUANTITY = re.compile(r"^\d+(?:[.,]\d+)?(?:g|kg|ml|cl|l)$")


def quantities(values) -> set[str]:
    """Mengenangaben wie „500ml“ oder „1,5l“, auch wenn Zahl und Einheit getrennt stehen."""
    text = " ".join(str(value) for value in values).casefold().replace(" ", "")
    return {match.replace(",", ".") for match in re.findall(r"\d+(?:[.,]\d+)?(?:kg|ml|cl|g|l)(?![a-zäöü])", text)}


def verdict(ki: list[str], before: list[str], name) -> tuple[list[str], list[str]]:
    """(Verdacht, unbekannte Wörter) auf dem KI-Bild. name: Produktname oder Liste von Namen.

    Verdacht: ein Wort, das einem bekannten Wort ähnelt, ohne ihm zu gleichen („almigurt“);
    eine Mengenangabe, die weder auf der Vorlage noch im Namen steht („300ml“ statt „500ml“);
    gar keine Schrift auf dem KI-Bild, obwohl die Vorlage welche hat.
    Kein Verdacht: Leerzeichen und Akzente („LaBrique“, „CAFFE“) und Einzahl/Mehrzahl („olive“).
    """
    names = [name] if isinstance(name, str) else list(name)
    known = tokens(before) | tokens(names)
    # Getrennt geschrieben, was bekannt zusammensteht („La Brique“ auf dem KI-Bild, „LaBrique“ im Original).
    ki_words, split_ok = token_list(ki), set()
    for size in (2, 3):
        for start in range(len(ki_words) - size + 1):
            if "".join(ki_words[start:start + size]) in known:
                split_ok.update(ki_words[start:start + size])
    typos, unknown = [], []
    if not ki and before:
        return ["keine Schrift erkannt"], []
    known_amounts = quantities(before) | quantities(names)
    typos += sorted(f"Menge {amount}" for amount in quantities(ki) - known_amounts if known_amounts)
    # Nur längere Wörter: kurze Silben, Zahlen und Einheiten liest das Modell oft unterschiedlich.
    for word in sorted(set(ki_words)):
        if len(word) < 4 or word.isdigit() or word in known or word in split_ok or QUANTITY.match(word):
            continue
        if any(other in known for other in (word + "s", word + "n", word + "e", word[:-1])):
            continue
        close = max((SequenceMatcher(None, word, other).ratio() for other in known), default=0)
        (typos if close >= 0.6 else unknown).append(word)
    return typos, unknown


def main() -> None:
    started = time.monotonic()
    budget = min(float(CONFIG.get("budget_minutes", 180)), 690) * 60
    result: dict[str, dict] = {}

    def save() -> None:
        (OUT / "check.json").write_text(json.dumps(result, ensure_ascii=False, indent=1))

    def stop() -> None:  # Lauf endet sicher vor der Kaggle-Grenze, Teilergebnis bleibt
        save()
        os._exit(0)

    watchdog = threading.Timer(budget + 120, stop)
    watchdog.daemon = True
    watchdog.start()

    report_path = next(Path("/kaggle/input").rglob("report.json"))
    folder = report_path.parent
    items = [item for item in json.loads(report_path.read_text())["items"] if item.get("kind") == "artikel"
             and not item.get("error")]
    print(f"{len(items)} Bilder aus {folder}", flush=True)
    install()
    processor, model = load()
    print("Modell geladen", round(time.monotonic() - started), "s", flush=True)
    for index, item in enumerate(items):
        if time.monotonic() - started > budget:
            print(f"Zeitbudget nach {index} Bildern erreicht", flush=True)
            break
        key = item["key"]
        ki, before = folder / f"{key}-ki.jpg", folder / f"{key}-vorher.jpg"
        if not ki.exists() or not before.exists():
            continue
        try:
            ki_words = transcribe(processor, model, ki)
            before_words = transcribe(processor, model, before)
            typos, unknown = verdict(ki_words, before_words, item.get("name") or "")
            result[key] = {"ok": not typos, "tippfehler": typos, "unbekannt": unknown, "ki": ki_words,
                           "vorher": before_words}
        except Exception as error:  # noqa: BLE001 - ein Bild darf scheitern
            traceback.print_exc()
            result[key] = {"ok": False, "fehler": f"{type(error).__name__}: {error}"[:200]}
        if index % 25 == 0:
            print(index, key, json.dumps(result[key], ensure_ascii=False)[:300], flush=True)
            save()
    save()
    print("fertig", len(result), "geprüft,", sum(1 for value in result.values() if not value.get("ok")), "verdächtig",
          flush=True)


if __name__ == "__main__":
    main()
