#!/usr/bin/env python3
import argparse
import hashlib
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
ALLOW = [
    "manifest.json", "main.js", "bridge.js", "LICENSE", "THIRD_PARTY_NOTICES.md",
    "shared/defaults.js", "shared/china-domains.js", "shared/domain-rules.js",
    "shared/timezone-core.js", "shared/settings-migration.js",
    "popup/popup.html", "popup/popup.js", "popup/popup.css",
    "options/options.html", "options/options.js", "options/options.css",
    "icons/icon16.png", "icons/icon48.png", "icons/icon128.png",
]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    parser.add_argument("--browser", choices=["chrome", "firefox"], default="chrome")
    args = parser.parse_args()
    output = pathlib.Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    missing = [name for name in ALLOW if not (ROOT / name).is_file()]
    if missing:
        raise SystemExit("Missing package files: " + ", ".join(missing))
    if len(ALLOW) != len(set(ALLOW)):
        raise SystemExit("Duplicate package path in ALLOW list")
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in sorted(ALLOW):
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            data = (ROOT / name).read_bytes()
            if name == "manifest.json" and args.browser == "firefox":
                manifest = json.loads(data)
                manifest.pop("minimum_chrome_version", None)
                manifest["browser_specific_settings"] = {"gecko": {
                    "id": "timezone-manager-lite@aurora209.github.io",
                    "strict_min_version": "128.0",
                    "update_url": "https://github.com/Aurora209/TimezoneManagerLite/releases/latest/download/firefox-updates.json",
                    "data_collection_permissions": {"required": ["none"]}
                }}
                manifest["options_ui"] = {"page": manifest.pop("options_page"), "open_in_tab": True}
                data = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
            archive.writestr(info, data)
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    print(f"package={output}")
    print(f"sha256={digest}")
    print(f"files={len(ALLOW)}")

if __name__ == "__main__":
    main()
