"""Restrict a disposable CI checkout to languages enabled in the public app."""
import json
import os
from pathlib import Path


def german_only(root: Path) -> None:
    project = root / "project.yml"
    spec = project.read_text()
    expected = "CFBundleLocalizations: [de, en, tr]"
    if spec.count(expected) != 1:
        raise ValueError("Sprachkonfiguration im XcodeGen-Projekt prüfen")
    resources = root / "Preisfuchs" / "Resources"
    for filename in ("InfoPlist.xcstrings", "Localizable.xcstrings"):
        path = resources / filename
        catalog = json.loads(path.read_text())
        if catalog["sourceLanguage"] != "de":
            raise ValueError(f"{filename} hat keine deutsche Ausgangssprache")
        for entry in catalog["strings"].values():
            # German literal keys are already the source text. Preserve explicit
            # German values for format strings, named keys and permission prompts.
            localized = entry.pop("localizations", {})
            if "de" in localized:
                entry["localizations"] = {"de": localized["de"]}
        path.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n")
    project.write_text(spec.replace(expected, "CFBundleLocalizations: [de]"))
    print("Deutsche Store-Fassung ohne Sprachvorschau vorbereitet.")


if __name__ == "__main__":
    if os.getenv("CI") != "true":
        raise SystemExit("Nur für eine temporäre CI-Arbeitskopie.")
    german_only(Path(__file__).resolve().parents[1])
