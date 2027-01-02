"""Capture the native inner panel for the running Duo UI test on the Mac runner."""

import re
import struct
import subprocess
import sys
import time
from pathlib import Path


def capture_inner(udid: str, display: str, request: Path) -> None:
    result = request.with_suffix(".png")
    temporary = request.with_suffix(".partial.png")
    deadline = time.monotonic() + 35
    while time.monotonic() < deadline:
        subprocess.run(["xcrun", "simctl", "io", udid, "screenshot", f"--display={display}", str(temporary)],
                       check=False, timeout=25)
        if temporary.exists():
            data = temporary.read_bytes()
            if len(data) > 40_000 and data.startswith(b"\x89PNG\r\n\x1a\n"):
                dimensions = struct.unpack(">II", data[16:24])
                if sorted(dimensions) == [2007, 2853]:
                    temporary.replace(result)
                    print(f"Natives Duo-Innenbild: {dimensions[0]} × {dimensions[1]}", flush=True)
                    return
            temporary.unlink()
        time.sleep(1)
    request.with_suffix(".failed").touch()


def main(udid: str, runner_id: str) -> None:
    ports = subprocess.check_output(["xcrun", "simctl", "io", udid, "enumerate"], text=True, timeout=15)
    print(ports, flush=True)
    bindings = re.findall(r"UUID:\s*([0-9A-Fa-f-]{36})[^\n]*\n(?:(?!^\s*UUID:).)*?Default width:\s*(\d+)",
                          ports, flags=re.MULTILINE | re.DOTALL)
    identifier = re.search(r"^\s*\((\d+)\) LCD-1:", ports, flags=re.MULTILINE)
    display = identifier[1] if identifier else next((port for port, width in bindings if width in {"2007", "2853"}), "3")
    print(f"Port für das Duo-Innendisplay: {display}", flush=True)
    runner_data = None
    while runner_data is None:
        completed = subprocess.run(["xcrun", "simctl", "get_app_container", udid, runner_id, "data"],
                                   capture_output=True, text=True, timeout=10)
        if completed.returncode == 0:
            runner_data = Path(completed.stdout.strip())
        else:
            time.sleep(1)

    print("Warte auf Aufnahmeanfragen des Duo-Test-Runners.", flush=True)
    while True:
        for request in (runner_data / "tmp").glob("korblo-duo-*.request"):
            try:
                capture_inner(udid, display, request)
            except subprocess.TimeoutExpired:
                print(f"simctl hat für Bildschirm {display} innerhalb von 25 Sekunden kein PNG geschrieben.", flush=True)
                request.with_suffix(".failed").touch()
            request.unlink(missing_ok=True)
        time.sleep(0.3)


if __name__ == "__main__":
    main(*sys.argv[1:])
