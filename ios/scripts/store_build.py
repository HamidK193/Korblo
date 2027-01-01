"""Prüft ausschließlich Korblo 1.0.1 (20) oder ordnet den Build dem manuellen Entwurf zu."""

import os
import re
import sys

from testflight_external import Client, private_key_pem

APP = "6846186681"
VERSION = "1.0.1"
BUILD = "20"


class Stop(Exception):
    """Nur konstante Meldungen. Keine Antworten oder Freitexte aus App Store Connect ausgeben."""


def require(condition, reason):
    if not condition:
        raise Stop(reason)


def read(api, path, **params):
    status, payload = api.call("GET", path, params)
    require(status == 200, f"Apple GET {path.split('/')[-1]} HTTP {status}")
    require("data" in payload and not payload.get("links", {}).get("next"), "Unvollständige Antwort.")
    return payload["data"]


def single(rows, kind):
    require(isinstance(rows, list) and len(rows) == 1, f"Keine eindeutige Auswahl für {kind}.")
    row = rows[0]
    require(row["type"] == kind and re.fullmatch(r"[a-zA-Z0-9-]+", row["id"]), "Ungültige Ressource.")
    return row


def inspect(api):
    app = read(api, f"/apps/{APP}", **{"fields[apps]": "bundleId"})
    require(app["type"] == "apps" and app["id"] == APP and
            app["attributes"]["bundleId"] == "de.korblo.app", "Falsche App.")
    version = single(read(api, f"/apps/{APP}/appStoreVersions", **{
        "filter[platform]": "IOS", "filter[versionString]": VERSION,
        "fields[appStoreVersions]": "platform,versionString,releaseType,appVersionState",
    }), "appStoreVersions")
    v = version["attributes"]
    require(v["versionString"] == VERSION and v["platform"] == "IOS", "Falsche Version.")
    require(v["appVersionState"] == "PREPARE_FOR_SUBMISSION", "Version ist kein bearbeitbarer Erstentwurf.")
    require(v["releaseType"] == "MANUAL", "Keine manuelle Veröffentlichung.")
    print("de.korblo.app iOS 1.0.1 PREPARE_FOR_SUBMISSION MANUAL")

    rows = read(api, "/builds", **{
        "filter[app]": APP, "filter[preReleaseVersion.version]": VERSION,
        "filter[preReleaseVersion.platform]": "IOS", "filter[version]": BUILD,
        "filter[processingState]": "PROCESSING,FAILED,INVALID,VALID",
        "fields[builds]": "version,processingState,expired,usesNonExemptEncryption,buildAudienceType",
    })
    require(rows, "Apple listet Build 20 für iOS 1.0.1 noch nicht.")
    build = single(rows, "builds")
    b = build["attributes"]
    require(b["version"] == BUILD, "Falscher Build.")
    state = b["processingState"]
    if state in ("PROCESSING", "FAILED", "INVALID"):
        raise Stop(f"Build 20 Bearbeitungsstatus {state}.")
    require(b["processingState"] == "VALID", "Build ist noch nicht VALID.")
    require(b["expired"] is False, "Build abgelaufen oder Ablauf unklar.")
    require(b["buildAudienceType"] == "APP_STORE_ELIGIBLE", "Kein freigabefähiger Store-Build.")
    require(b["usesNonExemptEncryption"] is False, "Exportkonformität offen.")
    print("Build 20 VALID APP_STORE_ELIGIBLE expired=false usesNonExemptEncryption=false")

    path = f"/appStoreVersions/{version['id']}/relationships/build"
    target = {"type": "builds", "id": build["id"]}
    current = read(api, path)
    if current is not None:
        require(current["type"] == target["type"] and current["id"] == target["id"],
                "Anderer Build zugeordnet. Abbruch ohne Ersetzung.")
    print("Zugeordneter Build:", "20" if current else "keiner")
    return path, target, current is not None


def run(api, operation):
    require(operation in ("status", "attach"), "Unbekannte Aktion.")
    path, target, attached = inspect(api)
    if operation == "attach" and not attached:
        status, _ = api.call("PATCH", path, body={"data": target})
        require(status in (200, 204), f"Apple PATCH build HTTP {status}")
        require(inspect(api) == (path, target, True), "Zuordnung nicht bestätigt. Nur Status erneut prüfen.")


def main():
    try:
        operation = os.environ.get("STORE_OPERATION", "status")
        api = Client(os.environ["ASC_KEY_ID"].strip(), os.environ["ASC_ISSUER_ID"].strip(),
                     private_key_pem(os.environ["ASC_KEY_P8_BASE64"]), operation != "attach")
        run(api, operation)
    except Stop as error:
        print(f"::error::{error}")
        return 1
    except Exception:
        print("::error::Konfiguration, Transport oder Antwortformat prüfen.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
