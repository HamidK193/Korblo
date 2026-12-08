"""Läuft als Kaggle-Script auf einer Gratis-GPU und erzeugt KI-Produktbilder (Prototyp).

Wird von `ai_packshots.py` hochgeladen; die Zeile MANIFEST unten wird dabei ersetzt.
- Markenartikel: Bildbearbeitung mit dem Open-Food-Facts-Foto als Vorlage (gleiche Packung,
  gleiche Schrift, Studio-Look).
- Basics: komplett erzeugtes, neutrales Bild ohne Marke und ohne Schrift.

Sicherheit: Modelle nur aus den offiziellen Hugging-Face-Konten, auf eine feste Revision
gepinnt, nur safetensors (kein Pickle). Python-Pakete mit fester Version von PyPI.
"""
import gc
import io
import json
import os
import subprocess
import sys
import threading
import time
import traceback
import urllib.request
from pathlib import Path

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

MANIFEST = {}  # wird beim Hochladen ersetzt

PACKAGES = ["diffusers==0.43.0", "transformers==5.24.1", "accelerate==1.16.0"]
# Apache 2.0, kommerziell nutzbar. Plan B bei schlechter Schrift: Qwen/Qwen-Image-Edit-2511
# (Apache 2.0, 20B, braucht 4-Bit-Quantisierung für Kaggle).
MODELS = {
    "flux2-klein-4b": ("black-forest-labs/FLUX.2-klein-4B", "e7b7dc27f91deacad38e78976d1f2b499d76a294"),
}
USER_AGENT = "Korblo-Packshot/0.2 (prototype)"
OUT = Path("/kaggle/working/out")

EDIT_PROMPT = (
    "Turn this photo into a professional e-commerce packshot of exactly the same product. "
    "Straight front view, product upright and centered, filling about 80 percent of the frame. "
    "Soft, even studio lighting, plain light cream background, subtle soft shadow below the product. "
    "Keep the packaging shape, colours, logo and every printed word exactly as in the photo; "
    "do not invent or change any text. Remove hands, shelves, price tags and all other objects."
)
BASIC_PROMPT = (
    "Professional e-commerce packshot of {subject}. Straight front view, centered, "
    "soft even studio lighting, plain light cream background, subtle soft shadow. "
    "No brand, no logo, no text or letters anywhere. Photorealistic, sharp, high detail."
)


def install() -> None:
    subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", *PACKAGES],
                   check=True)


def fetch(url: str, max_side: int):
    from PIL import Image, ImageOps

    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        image = Image.open(io.BytesIO(response.read()))
    image = ImageOps.exif_transpose(image).convert("RGB")
    image.thumbnail((max_side, max_side))
    return image


def load(model_key: str):
    import torch

    repo, revision = MODELS[model_key]
    # T4/P100 rechnen bf16 nur emuliert und fallen dann auf speicherhungrige Attention zurück.
    dtype = torch.bfloat16 if torch.cuda.get_device_capability(0)[0] >= 8 else torch.float16
    vram = torch.cuda.get_device_properties(0).total_memory / 2**30
    gpus = torch.cuda.device_count()
    from diffusers import Flux2KleinPipeline

    options = {"revision": revision, "torch_dtype": dtype, "use_safetensors": True}
    if vram >= 22:
        pipe, placement = Flux2KleinPipeline.from_pretrained(repo, **options).to("cuda"), "cuda"
    elif gpus >= 2:  # Kaggle T4 x2: Textmodell und Bildmodell auf je eine Karte (Lauf v5: 26 s pro Bild)
        pipe, placement = Flux2KleinPipeline.from_pretrained(repo, device_map="balanced", **options), "balanced"
    else:  # eine 16-GB-Karte: Modellteile nacheinander auf die GPU
        pipe, placement = Flux2KleinPipeline.from_pretrained(repo, **options), "offload"
        pipe.enable_model_cpu_offload()
    if hasattr(pipe, "vae") and hasattr(pipe.vae, "enable_tiling"):
        pipe.vae.enable_tiling()
    pipe.set_progress_bar_config(disable=True)
    device = {"gpu": torch.cuda.get_device_name(0), "gpus": gpus, "vram_gb": round(vram), "dtype": str(dtype),
              "placement": placement, "reference_px": 1024 if vram >= 22 or gpus >= 2 else 768}
    print("GPU", json.dumps(device), flush=True)
    return pipe, device


def generate(pipe, item: dict, seed: int, reference_px: int):
    import torch

    generator = torch.Generator("cpu").manual_seed(seed)
    reference = fetch(item["photo_url"], reference_px) if item.get("photo_url") else None
    prompt = EDIT_PROMPT if reference is not None else BASIC_PROMPT.format(subject=item["subject"])
    options = {"prompt": prompt, "height": 1024, "width": 1024, "guidance_scale": 1.0,
               "num_inference_steps": 4, "generator": generator}
    if reference is not None:
        options["image"] = [reference]
    with torch.inference_mode():
        image = pipe(**options).images[0]
    if max(high for _, high in image.getextrema()) < 8:
        raise ValueError("Bild ist schwarz (numerischer Überlauf in fp16)")
    return image, reference


def save(report: dict) -> None:
    (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    # Mit in die Ausgabe: die Freigabe braucht die Vorlage-Fotos, auch wenn erst ein späterer
    # GitHub-Lauf (mode=fetch) das Ergebnis abholt.
    (OUT / "manifest.json").write_text(json.dumps(MANIFEST, ensure_ascii=False))
    started_all = time.monotonic()
    # Kaggle bricht nach 12 h ab und verwirft dann die Ausgabe: deshalb höchstens 11,5 h.
    budget = min(float(MANIFEST.get("budget_minutes", 45)), 690) * 60
    report = {"model": MANIFEST["model"], "stages": {}, "items": []}

    def stop_after_budget() -> None:  # Lauf endet sicher, damit Protokoll und Bilder ankommen
        report["stopped"] = "Zeitbudget erreicht"
        save(report)
        print("Zeitbudget erreicht, Lauf wird beendet", flush=True)
        os._exit(0)

    watchdog = threading.Timer(budget + 120, stop_after_budget)
    watchdog.daemon = True
    watchdog.start()
    install()
    report["stages"]["install_s"] = round(time.monotonic() - started_all, 1)
    save(report)
    model_key = MANIFEST["model"]
    pipe, device = load(model_key)
    import torch
    report["device"] = device
    report["stages"]["load_s"] = round(time.monotonic() - started_all, 1)
    save(report)
    print("Stufen", json.dumps(report["stages"]), flush=True)
    failures = 0
    for index, item in enumerate(MANIFEST["items"]):
        if time.monotonic() - started_all > budget:
            report["stopped"] = f"Zeitbudget nach {index} Bildern erreicht"
            break
        entry = {"key": item["key"], "kind": item["kind"], "name": item.get("name")}
        started = time.monotonic()
        try:
            try:  # größere Vorlage = sauberere Schrift; bei Speichermangel kleinere Vorlage
                image, reference = generate(pipe, item, seed=1000 + index, reference_px=device["reference_px"])
            except torch.cuda.OutOfMemoryError:
                if device["reference_px"] <= 768 or not item.get("photo_url"):
                    raise
                gc.collect()
                torch.cuda.empty_cache()
                image, reference = generate(pipe, item, seed=1000 + index, reference_px=768)
                entry["reference_px"] = 768
            image.save(OUT / f"{item['key']}-ki.jpg", quality=90)
            if reference is not None:  # Vorlage klein, nur für die Prüfseite
                reference.thumbnail((512, 512))
                reference.save(OUT / f"{item['key']}-vorher.jpg", quality=80)
            entry["seconds"] = round(time.monotonic() - started, 1)
            failures = 0
        except Exception as error:  # noqa: BLE001 - ein Bild darf scheitern
            entry["error"] = f"{type(error).__name__}: {error}"[:300]
            traceback.print_exc()
            gc.collect()
            torch.cuda.empty_cache()
            if not isinstance(error, OSError):  # Netz- und Bildfehler beim Foto zählen nicht
                failures += 1
        report["items"].append(entry)
        if failures >= 8:  # GPU in schlechtem Zustand: lieber beenden als Stunden verschwenden
            report["stopped"] = f"{failures} Fehler hintereinander nach {index + 1} Bildern"
            break
        print(json.dumps(entry, ensure_ascii=False), flush=True)
        save(report)
    save(report)


main()
