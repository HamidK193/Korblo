"""KI-Produktbilder auf einer eigenen GPU statt auf Kaggle: Windows-PC mit AMD-Karte, per SSH.

Derselbe Kernel wie auf Kaggle (kaggle/ai_packshot_kernel.py) mit denselben Prüfregeln; nur die
Pfade kommen aus Umgebungsvariablen. Auf dem PC liegen unter KORBLO_GPU_ROOT (Default A:/korblo):
venv/ (Python 3.12 mit PyTorch für ROCm), hf/ (Modelle, feste Revisionen) und runs/<name>/.
Keine Warteschlange und kein Wochenlimit wie bei Kaggle. Ein Lauf rechnet auf dem PC weiter,
auch wenn die SSH-Verbindung endet.

  setup                                                   Pakete und Modelle auf den PC laden
  run NAME [--gtins a,b] [--gtins-file F] [--basics x,y] [--variants N] [--minutes 600] [--after LAUF]
      [--model zimage-turbo]                              --after: erst starten, wenn LAUF fertig ist;
                                                          --model: anderes Bildmodell (zimage-turbo nur Basics)
      [--manual-review]                                  nur Basics: automatische Prüfung zurückstellen.
                                                          Standard: eine Fassung für Basics, zwei mit Vorlage.
      [--max-image-size 768]                              nur Basics: höchstens 768 px Kantenlänge.
  check NAME (--input RUN | --input-dir ORDNER) [--keys-file F] [--after LAUF]   Bilder eines Laufs prüfen
  status NAME                                             Stand und Ende des Protokolls
  fetch NAME ZIEL                                         Ergebnis (out/) holen
  release NAME ORDNER --gtins-file F                      freigegebene Bilder als Zip in das private
                                                          Release packshots-pc-NAME (für publish_packshots)
  waechter                                                für den lokalen Zeitgeber (alle 10 min): PC wach
                                                          halten, solange Läufe offen sind (bis 18 Uhr), nach
                                                          Neustart verlorene Läufe neu einreihen (nie bei Spiel)

Umgebung: KORBLO_GPU_HOST (user@host), KORBLO_GPU_KEY (SSH-Schlüssel), optional KORBLO_GPU_ROOT
und KORBLO_GPU_DEVICES (HIP_VISIBLE_DEVICES, falls eine Onboard-Grafik mitzählt);
SUPABASE_URL und SUPABASE_ANON_KEY (öffentlich) für Katalognamen und Preisliste.
"""
from __future__ import annotations

import argparse
import ast
import json
import os
import subprocess
import tempfile
import zipfile
from pathlib import Path

import ai_packshots as job

ROOT = os.getenv("KORBLO_GPU_ROOT", "A:/korblo").rstrip("/")
# Wie im Kernel gepinnt (PACKAGES); PyTorch für ROCm ist im venv schon installiert.
SETUP_PACKAGES = ["diffusers==0.43.0", "transformers==5.24.1", "accelerate==1.16.0", "gguf==0.19.0", "peft==0.22.0"]


def win(path: str) -> str:
    return path.replace("/", "\\")


def ssh_args() -> tuple[list[str], str]:
    host = os.getenv("KORBLO_GPU_HOST")
    if not host:
        raise SystemExit("KORBLO_GPU_HOST fehlt (user@host)")
    key = os.getenv("KORBLO_GPU_KEY")
    return (["-i", key] if key else []) + ["-o", "BatchMode=yes", "-o", "ServerAliveInterval=30"], host


def remote(command: str, check: bool = True) -> str:
    """Befehl auf dem PC (cmd.exe)."""
    options, host = ssh_args()
    result = subprocess.run(["ssh", *options, host, command], capture_output=True, text=True,
                            encoding="utf-8", errors="replace")
    output = (result.stdout + result.stderr).strip()
    if check and result.returncode != 0:
        raise SystemExit(f"Auf dem PC fehlgeschlagen ({command[:60]}…): {output[-800:]}")
    return output


def copy_to(sources: list[Path], target: str, recursive: bool = False) -> None:
    options, host = ssh_args()
    subprocess.run(["scp", "-q", *options, *(["-r"] if recursive else []), *map(str, sources), f"{host}:{target}"],
                   check=True)


def copy_from(source: str, target: Path) -> None:
    options, host = ssh_args()
    target.mkdir(parents=True, exist_ok=True)
    subprocess.run(["scp", "-q", "-r", *options, f"{host}:{source}", str(target)], check=True)


def kernel_constant(name: str):
    """MODELS und CHECK_MODEL stehen nur im Kernel; hier gelesen statt doppelt gepflegt."""
    for node in ast.parse(job.KERNEL_TEMPLATE.read_text()).body:
        if isinstance(node, ast.Assign) and any(getattr(t, "id", None) == name for t in node.targets):
            return ast.literal_eval(node.value)
    raise SystemExit(f"{name} nicht im Kernel gefunden")


def launcher(run: str, input_out: str | None, after: str | None = None) -> str:
    lines = ["@echo off", f"cd /d {win(run)}", f"set HF_HOME={win(ROOT)}\\hf", "set HF_HUB_OFFLINE=1",
             "set PYTHONUTF8=1", f"set KORBLO_OUT={win(run)}\\out", f"set KORBLO_TEMP={win(run)}\\temp",
             # AMD: keine lange Kernel-Suche je neuer Bildgröße (jede Vorlage hat ein anderes Format)
             "set MIOPEN_FIND_MODE=FAST", "set PYTORCH_ALLOC_CONF=expandable_segments:True"]
    if input_out:
        lines.append(f"set KORBLO_INPUT={win(input_out)}")
    if os.getenv("KORBLO_GPU_DEVICES"):
        lines.append(f"set HIP_VISIBLE_DEVICES={os.environ['KORBLO_GPU_DEVICES']}")
    if after:  # zwei Läufe zugleich passen nicht in den Grafikspeicher; der PC wartet selbst, ohne SSH
        done = f"{win(ROOT)}\\runs\\{after}\\exit.txt"
        lines.append(f'powershell -NoProfile -Command "while (-not (Test-Path {done})) {{ Start-Sleep -Seconds 60 }}"')
    lines += ["del exit.txt 2>nul",
              # Windows soll während des Laufs nicht in den Energiesparmodus gehen (nur so lange)
              'start "" /b powershell -NoProfile -ExecutionPolicy Bypass -File keepawake.ps1',
              f'"{win(ROOT)}\\venv\\Scripts\\python.exe" -u script.py > log.txt 2>&1',
              "echo %ERRORLEVEL% > exit.txt"]
    return "\r\n".join(lines) + "\r\n"


# Hält den PC wach, bis exit.txt da ist; ändert keine Energieeinstellungen.
KEEP_AWAKE = """$api = Add-Type -PassThru -Name Power -Namespace Korblo -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
'@
[void]$api::SetThreadExecutionState(2147483649)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
while (-not (Test-Path exit.txt)) { Start-Sleep -Seconds 60 }
[void]$api::SetThreadExecutionState(2147483648)  # ES_CONTINUOUS: wieder normal
"""


# Hält den PC wach, solange ein Lauf rechnet oder eingereiht ist (sein run.cmd lebt), höchstens bis 18 Uhr
# (abends gestartet: bis 18 Uhr am Folgetag); schlafen.txt beendet sofort. Danach schläft Windows wie gewohnt.
WACH = r"""$api = Add-Type -PassThru -Name Wach -Namespace KorbloWach -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
'@
$ende = (Get-Date).Date.AddHours(18); if ((Get-Date) -ge $ende) { $ende = $ende.AddDays(1) }
function Offen { @(Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" | Where-Object { $_.CommandLine -like '*\runs\*\run.cmd*' }).Count }
[void]$api::SetThreadExecutionState(2147483649)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
while ((Get-Date) -lt $ende -and -not (Test-Path ROOT\schlafen.txt) -and (Offen) -gt 0) { Start-Sleep -Seconds 60 }
[void]$api::SetThreadExecutionState(2147483648)  # wieder normal
"""

# Läuft auf dem PC (waechter): Läufe der letzten 24 h ohne exit.txt, deren run.cmd nicht mehr lebt (Neustart),
# neu einreihen, außer ein Spiel läuft; dann wach.ps1 starten, falls Läufe offen sind und es nicht schon läuft.
# Ein absichtlich abgebrochener Lauf braucht deshalb eine exit.txt; ein gerade angelegter (< 3 min) bleibt start() überlassen.
WAECHTER = r"""$root = 'ROOT'
function Starte($cmd, $dir) {
  (Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$cmd; CurrentDirectory=$dir}).ProcessId
}
function Lebend { @(Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" | Where-Object { $_.CommandLine -like '*\runs\*\run.cmd*' } |
  ForEach-Object { ($_.CommandLine -split '\\runs\\')[1] -replace '\\run\.cmd.*', '' }) }
# nur echte Spiele: Wallpaper Engine (laeuft dauernd), Launcher, Clients, Dienste und Helfer zaehlen nicht
$spiel = Get-Process | Where-Object { $_.Path -and
  $_.Path -match 'steamapps\\common|Riot Games|Epic Games|XboxGames|EA Games|Ubisoft|Battle\.net' -and
  $_.Path -notmatch 'wallpaper_engine|Epic Games\\Launcher|Riot Client' -and
  $_.Name -notmatch '^wallpaper|launcher|client|helper|service|crash|updater|overlay|^battle\.net$|^agent$|^eadesktop$|^upc$|uplay' } |
  Select-Object -First 1
$lebt = Lebend
$grenze = (Get-Date).AddHours(-24)
$verwaist = @(Get-ChildItem "$root\runs" -Directory | Where-Object {
  (Test-Path "$($_.FullName)\run.cmd") -and -not (Test-Path "$($_.FullName)\exit.txt") -and
  (Get-Item "$($_.FullName)\run.cmd").LastWriteTime -gt $grenze -and
  (Get-Item "$($_.FullName)\run.cmd").LastWriteTime -lt (Get-Date).AddMinutes(-3) -and $lebt -notcontains $_.Name } |
  Sort-Object { (Get-Item "$($_.FullName)\run.cmd").LastWriteTime })
if ($spiel) { "Spiel laeuft ($($spiel.Name)): nichts neu eingereiht" }
else { foreach ($d in $verwaist) { "neu eingereiht: $($d.Name) (Prozess $(Starte "cmd.exe /c $($d.FullName)\run.cmd" $d.FullName))" } }
$offen = @(Lebend)
$wach = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*-File*wach.ps1*' }).Count
if ($offen.Count -gt 0 -and $wach -eq 0) { "wach.ps1 gestartet (Prozess $(Starte "powershell -NoProfile -ExecutionPolicy Bypass -File $root\wach.ps1" $root))"; $wach = 1 }
"offen: $($offen -join ', '); wach.ps1: $wach"
"""


def waechter() -> None:
    """Vom lokalen Zeitgeber aufgerufen: PC wach halten, solange die Reihe Arbeit hat; nach einem Neustart
    die verlorenen Läufe neu einreihen. Offline: nichts tun."""
    options, host = ssh_args()
    if subprocess.run(["timeout", "25", "ssh", "-o", "ConnectTimeout=10", *options, host, "echo ok"],
                      capture_output=True).returncode != 0:
        print("PC offline")
        return
    with tempfile.TemporaryDirectory() as folder:
        for name, text in (("wach.ps1", WACH), ("waechter.ps1", WAECHTER)):
            (Path(folder) / name).write_text(text.replace("ROOT", win(ROOT)), encoding="utf-8")
        copy_to([Path(folder) / "wach.ps1", Path(folder) / "waechter.ps1"], f"{ROOT}/")
    print(remote(f'powershell -NoProfile -ExecutionPolicy Bypass -File "{win(ROOT)}\\waechter.ps1"', check=False))


def start(name: str, manifest: dict, input_out: str | None = None, after: str | None = None) -> None:
    run = f"{ROOT}/runs/{name}"
    if "0" != remote(f'if exist "{win(run)}\\script.py" (echo 1) else (echo 0)'):
        raise SystemExit(f"Lauf {name} gibt es schon auf dem PC; anderen Namen wählen")
    remote(f'mkdir "{win(run)}\\out" "{win(run)}\\temp"')
    with tempfile.TemporaryDirectory() as folder:
        local = Path(folder)
        (local / "script.py").write_text(job.render_kernel(manifest), encoding="utf-8")
        (local / "run.cmd").write_text(launcher(run, input_out, after), encoding="utf-8", newline="")
        (local / "keepawake.ps1").write_text(KEEP_AWAKE, encoding="utf-8")
        copy_to([local / "script.py", local / "run.cmd", local / "keepawake.ps1"], f"{run}/")
    # Über WMI gestartet, damit der Lauf das Ende der SSH-Sitzung überlebt.
    command = (f"$p = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments "
               f"@{{CommandLine='cmd.exe /c {win(run)}\\run.cmd'; CurrentDirectory='{win(run)}'}}; $p.ProcessId")
    process = remote('powershell -NoProfile -Command "' + command + '"')
    print(f"Lauf {name} gestartet (Prozess {process})" + (f", wartet auf {after}" if after else ""), flush=True)


def release(name: str, folder: Path | None, gtins: list[str]) -> None:
    """Freigegebene Bilder und den für GTIN-Freigaben benötigten Teil des Manifests bündeln."""
    if not folder or not (folder / "manifest.json").exists():
        raise SystemExit("Ordner mit manifest.json fehlt (Ergebnis von fetch, …/out)")
    images = [folder / f"{gtin}-ki.jpg" for gtin in dict.fromkeys(gtins)]
    missing = [path.name for path in images if not path.exists()]
    if not images or missing:
        raise SystemExit(f"Keine GTINs oder Bilder fehlen: {missing[:5]}")
    manifest = json.loads((folder / "manifest.json").read_text())
    approved_gtins = {key for key in gtins if key.isascii() and key.isdigit()}
    with tempfile.TemporaryDirectory() as temp:
        archive = Path(temp) / f"packshots-pc-{name}.zip"
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_STORED) as bundle:  # JPEGs sind schon gepackt
            bundle.writestr("manifest.json", json.dumps({
                "items": [item for item in manifest["items"] if item["key"] in approved_gtins],
            }, ensure_ascii=False))
            for path in images:
                bundle.write(path, path.name)
        subprocess.run(["gh", "release", "create", f"packshots-pc-{name}", str(archive), "--prerelease",
                        "--title", f"KI-Bilder vom PC: {name}",
                        "--notes", f"{len(images)} freigegebene KI-Produktbilder für publish_packshots.py"],
                       check=True)
    print(f"{len(images)} Bilder im Release packshots-pc-{name}; Freigabe mit \"run\": \"pc-{name}\"")


def split(value: str | None) -> list[str]:
    return [part.strip() for part in (value or "").split(",") if part.strip()]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("mode", choices=["setup", "run", "check", "status", "fetch", "release", "waechter"])
    parser.add_argument("name", nargs="?")
    parser.add_argument("target", nargs="?", type=Path)
    parser.add_argument("--gtins")
    parser.add_argument("--gtins-file", type=Path)
    parser.add_argument("--basics")
    parser.add_argument("--variants", type=int)
    parser.add_argument("--manual-review", action="store_true",
                        help="nur Basics (run): Ergebnis vor Freigabe sichten; später mit check erneut prüfen")
    parser.add_argument("--max-image-size", type=int, choices=(768, 1024),
                        help="nur Basics (run): maximale Kantenlänge der erzeugten Bilder")
    parser.add_argument("--model", choices=sorted(kernel_constant("MODELS")),
                        help="Bildmodell (run); zimage-turbo nur für Basics")
    parser.add_argument("--minutes", type=int, default=600)
    parser.add_argument("--input")
    parser.add_argument("--input-dir", type=Path)
    parser.add_argument("--keys-file", type=Path)
    parser.add_argument("--after", help="erst nach diesem Lauf starten (run, check)")
    parser.add_argument("--manifest", type=Path, help="Liste hier speichern bzw. wiederverwenden (run)")
    args = parser.parse_args()
    if args.manual_review and args.mode != "run":
        parser.error("--manual-review ist nur für run")
    if args.max_image_size and args.mode != "run":
        parser.error("--max-image-size ist nur für run")
    if args.variants is not None and args.variants < 1:
        parser.error("--variants muss mindestens 1 sein")
    run = f"{ROOT}/runs/{args.name}"
    python = f'"{win(ROOT)}\\venv\\Scripts\\python.exe"'

    if args.mode == "setup":
        repos = [*kernel_constant("MODELS").values(), kernel_constant("CHECK_MODEL")]
        script = ["import os", f"os.environ['HF_HOME'] = r'{win(ROOT)}\\hf'",
                  "from huggingface_hub import hf_hub_download, snapshot_download"]
        for repo, revision in repos:  # nur safetensors und Konfiguration, keine Einzeldatei-Kopie
            # Qwen-Bildmodell nur quantisiert (QWEN_GGUF), nicht die 40 GB in bf16
            skip = ", 'transformer/*.safetensors'" if repo.startswith("Qwen/Qwen-Image") else ""
            script.append(f"print(snapshot_download({repo!r}, revision={revision!r}, allow_patterns=["
                          "'*.json', '*.txt', '*.jinja', '*/*.json', '*/*.txt', '*/*.jinja', '*/*.safetensors', "
                          f"'model-*.safetensors'], ignore_patterns=['*.bin', '*.pt', '*.pth'{skip}]), flush=True)")
        for repo, revision, filename in (kernel_constant("QWEN_GGUF"), kernel_constant("QWEN_LORA")):
            script.append(f"print(hf_hub_download({repo!r}, {filename!r}, revision={revision!r}), flush=True)")
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "download.py").write_text("\n".join(script) + "\n", encoding="utf-8")
            copy_to([Path(folder) / "download.py"], f"{ROOT}/download.py")
        print(remote(f"{python} -m pip install --disable-pip-version-check --progress-bar off -q "
                     + " ".join(SETUP_PACKAGES)))
        print(remote(f'{python} -u "{win(ROOT)}\\download.py"'))
        return
    if args.mode == "waechter":
        waechter()
        return
    if not args.name:
        raise SystemExit("Name des Laufs fehlt")
    if args.mode == "status":
        print(remote(f'if exist "{win(run)}\\exit.txt" (echo fertig, Code: & type "{win(run)}\\exit.txt") '
                     f'else (echo laeuft noch)', check=False))
        print(remote(f'powershell -NoProfile -Command "Get-Content -Tail 15 {win(run)}\\log.txt"', check=False))
        return
    if args.mode == "fetch":
        if not args.target:
            raise SystemExit("Zielordner fehlt")
        copy_from(f"{run}/out", args.target)
        print(f"Ergebnis in {args.target / 'out'}")
        return
    if args.mode == "release":
        release(args.name, args.target, split(args.gtins) + (
            split(args.gtins_file.read_text().replace("\n", ",")) if args.gtins_file else []))
        return
    if args.mode == "run":
        if args.manifest and args.manifest.exists():  # OFF-Abruf nicht wiederholen
            manifest = job.apply_overrides(json.loads(args.manifest.read_text()))
        else:
            gtins = split(args.gtins) + (split(args.gtins_file.read_text().replace("\n", ",")) if args.gtins_file else [])
            manifest = job.build_manifest(list(dict.fromkeys(gtins)), split(args.basics))
            if args.manifest:
                args.manifest.write_text(json.dumps(manifest, ensure_ascii=False))
        has_references = any(item["kind"] != "basic" for item in manifest["items"])
        if args.manual_review and has_references:
            parser.error("--manual-review ist nur für Basics ohne Bildvorlage")
        if args.max_image_size and has_references:
            parser.error("--max-image-size ist nur für Basics ohne Bildvorlage")
        manifest.update(budget_minutes=args.minutes, variants=args.variants or (2 if has_references else 1),
                        check=not args.manual_review)
        if args.max_image_size:
            manifest["max_image_size"] = args.max_image_size
        if args.model:
            if args.model not in kernel_constant("EDIT_MODELS") and has_references:
                raise SystemExit(f"{args.model} kann nur Basics (ohne Vorlage) erzeugen")
            manifest["model"] = args.model
        print(f"{len(manifest['items'])} Bilder werden auf dem PC erzeugt ({manifest['model']})", flush=True)
        start(args.name, manifest, after=args.after)
        return
    # check: Bilder eines früheren Laufs (auf dem PC oder hochgeladen) mit den aktuellen Regeln prüfen
    if args.input_dir:
        source = f"{ROOT}/runs/{args.name}-input"
        remote(f'mkdir "{win(source)}"')
        copy_to([args.input_dir], f"{source}/", recursive=True)
        input_out = f"{source}/{args.input_dir.name}"
    elif args.input:
        input_out = f"{ROOT}/runs/{args.input}/out"
    else:
        raise SystemExit("--input oder --input-dir fehlt")
    manifest = {"model": job.MODEL, "items": [], "source": "input", "check": True, "budget_minutes": args.minutes,
                "subjects": job.BASIC_SUBJECTS, "names": job.catalog_names(job.priced_gtins())}
    if args.keys_file:
        manifest["keys"] = split(args.keys_file.read_text().replace("\n", ","))
    start(args.name, manifest, input_out, after=args.after)


if __name__ == "__main__":
    main()
