#!/usr/bin/env python3
"""Fetch MetaCubeX GeoSite latest release, verify SHA-256, extract CN and update local data.

Only Python standard library modules are used. The parser intentionally fails closed
if the upstream protobuf structure or unknown CN record types appear. Known non-root
records are counted but not imported into the suffix-only database.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API_URL = "https://api.github.com/repos/MetaCubeX/meta-rules-dat/releases/latest"
USER_AGENT = "TimezoneManagerLite-GeoSiteCN-Updater/1.0"
MIN_RECORDS = 50_000
MAX_RECORDS = 300_000
# GeoSite enum: Plain (0), Regex (1), Domain/root suffix (2), Full/exact (3).
KNOWN_DOMAIN_TYPES = {0, 1, 2, 3}
ROOT_DOMAIN_TYPE = 2

def http_get(url: str, token: str | None = None) -> bytes:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=90) as response:
        return response.read()

def read_varint(buf: bytes, offset: int) -> tuple[int, int]:
    value = 0
    shift = 0
    while offset < len(buf):
        byte = buf[offset]
        offset += 1
        value |= (byte & 0x7F) << shift
        if not byte & 0x80:
            return value, offset
        shift += 7
        if shift > 70:
            raise ValueError("protobuf varint exceeds 64-bit range")
    raise ValueError("truncated protobuf varint")

def iter_fields(buf: bytes):
    offset = 0
    while offset < len(buf):
        key, offset = read_varint(buf, offset)
        field_no, wire_type = key >> 3, key & 7
        if field_no == 0:
            raise ValueError("protobuf field number 0 is invalid")
        if wire_type == 0:
            value, offset = read_varint(buf, offset)
        elif wire_type == 1:
            if offset + 8 > len(buf): raise ValueError("truncated fixed64 field")
            value, offset = buf[offset:offset+8], offset + 8
        elif wire_type == 2:
            length, offset = read_varint(buf, offset)
            if offset + length > len(buf): raise ValueError("truncated length-delimited field")
            value, offset = buf[offset:offset+length], offset + length
        elif wire_type == 5:
            if offset + 4 > len(buf): raise ValueError("truncated fixed32 field")
            value, offset = buf[offset:offset+4], offset + 4
        else:
            raise ValueError(f"unsupported protobuf wire type: {wire_type}")
        yield field_no, wire_type, value

def normalize_domain(value: str) -> str:
    value = value.strip().lower().rstrip(".")
    if not value or len(value) > 253 or any(ch.isspace() for ch in value):
        raise ValueError(f"invalid domain value: {value!r}")
    try:
        value.encode("ascii")
    except UnicodeEncodeError:
        value = value.encode("idna").decode("ascii")
    if not re.fullmatch(r"[a-z0-9_-]+(?:\.[a-z0-9_-]+)*", value):
        raise ValueError(f"unexpected domain syntax: {value!r}")
    return value

def extract_cn_domains(data: bytes, enforce_count_bounds: bool = True, *,
                       type_counts: dict[int, int] | None = None) -> list[str]:
    cn_domains = None
    for field_no, wire_type, entry in iter_fields(data):
        if field_no != 1 or wire_type != 2:
            continue
        code = None
        domain_records = []
        for site_field, site_wire, site_value in iter_fields(entry):
            if site_field == 1 and site_wire == 2:
                code = site_value.decode("ascii").lower()
            elif site_field == 2 and site_wire == 2:
                domain_type = 0  # Proto3 omits the default Plain enum value.
                domain_value = None
                for domain_field, domain_wire, domain_data in iter_fields(site_value):
                    if domain_field == 1 and domain_wire == 0:
                        domain_type = domain_data
                    elif domain_field == 2 and domain_wire == 2:
                        domain_value = domain_data.decode("utf-8")
                domain_records.append((domain_type, domain_value))
        if code == "cn":
            if cn_domains is not None:
                raise ValueError("duplicate CN category in GeoSite data")
            cn_domains = domain_records
    if cn_domains is None:
        raise ValueError("upstream geosite.dat does not contain the CN category")
    counts = {}
    for record_type, value in cn_domains:
        counts[record_type] = counts.get(record_type, 0) + 1
        if not value:
            raise ValueError("CN domain record has no value")
    unknown = set(counts) - KNOWN_DOMAIN_TYPES
    if unknown:
        raise ValueError(f"CN domain record types changed: {sorted(unknown)}; review parser before updating")
    if ROOT_DOMAIN_TYPE not in counts:
        raise ValueError("CN category has no root-domain (type 2) records")
    # The extension's offline database matches suffixes. Do not broaden exact
    # rules or evaluate upstream regex/keyword rules as domain suffixes.
    domains = sorted({normalize_domain(value) for kind, value in cn_domains
                      if kind == ROOT_DOMAIN_TYPE})
    if type_counts is not None:
        type_counts.update(sorted(counts.items()))
    if enforce_count_bounds and not MIN_RECORDS <= len(domains) <= MAX_RECORDS:
        raise ValueError(f"CN record count outside safety bounds: {len(domains)}")
    return domains

def render_js(domains: list[str]) -> str:
    escaped = "\\n".join(domains)
    return '(function(root){"use strict";' + f'root.TZM_CHINA_DOMAIN_DATA="{escaped}";' + f'root.TZM_CHINA_DOMAIN_COUNT={len(domains)};' + '})(globalThis);\n'

def update_from_release(release: dict, token: str | None, dry_run: bool = False) -> dict:
    assets = {asset["name"]: asset for asset in release.get("assets", [])}
    asset = assets.get("geosite.dat")
    if not asset:
        raise ValueError("latest upstream release has no geosite.dat asset")
    digest = asset.get("digest") or ""
    if not digest.startswith("sha256:"):
        raise ValueError("GitHub release asset does not expose a SHA-256 digest")
    source_sha = digest.split(":", 1)[1].lower()
    data = http_get(asset["browser_download_url"], None)  # Do not forward GitHub API credentials to the asset host.
    actual_sha = hashlib.sha256(data).hexdigest()
    if actual_sha != source_sha:
        raise ValueError(f"upstream SHA-256 mismatch: expected {source_sha}, got {actual_sha}")
    type_counts = {}
    domains = extract_cn_domains(data, type_counts=type_counts)
    ignored_count = sum(count for kind, count in type_counts.items() if kind != ROOT_DOMAIN_TYPE)
    output = ROOT / "shared/china-domains.js"
    new_js = render_js(domains)
    old_js = output.read_text(encoding="utf-8") if output.exists() else ""
    changed = new_js != old_js
    result = {
        "upstream_repository": "MetaCubeX/meta-rules-dat",
        "upstream_tag": release.get("tag_name"),
        "upstream_release_name": release.get("name"),
        "upstream_published_at": release.get("published_at"),
        "upstream_asset": "geosite.dat",
        "upstream_asset_sha256": actual_sha,
        "cn_root_domain_count": len(domains),
        "cn_record_type_counts": type_counts,
        "cn_non_root_records_skipped": ignored_count,
        "previous_packaged_file_changed": changed
    }
    if dry_run or not changed:
        return result

    output.write_text(new_js, encoding="utf-8")
    info_path = ROOT / "reports/source-info.json"
    info = json.loads(info_path.read_text(encoding="utf-8"))
    info.update({
        "version": "pending-patch-bump",
        "source_dataset": "MetaCubeX/meta-rules-dat latest release geosite.dat",
        "source_dataset_category": "CN",
        "source_dataset_sha256": actual_sha,
        "source_dataset_upstream_tag": release.get("tag_name"),
        "source_dataset_upstream_published_at": release.get("published_at"),
        "source_dataset_root_domain_count": len(domains),
        "source_dataset_cn_record_type_counts": type_counts,
        "source_dataset_cn_non_root_records_skipped": ignored_count,
        "packaged_database": "shared/china-domains.js",
        "packaged_database_sha256": hashlib.sha256(new_js.encode("utf-8")).hexdigest(),
        "china_detection": {
            "enabled_by_default": True,
            "suffixes": [".cn", ".xn--fiqs8s", ".xn--zfr164b"],
            "offline_root_domain_count": len(domains)
        }
    })
    info_path.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    version_path = ROOT / "manifest.json"
    manifest = json.loads(version_path.read_text(encoding="utf-8"))
    major, minor, patch = map(int, manifest["version"].split("."))
    new_version = f"{major}.{minor}.{patch + 1}"
    manifest["version"] = new_version
    version_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for ui_path in (ROOT / "options/options.html", ROOT / "popup/popup.html"):
        ui_text = ui_path.read_text(encoding="utf-8")
        ui_text = re.sub(r"v\d+\.\d+\.\d+", f"v{new_version}", ui_text)
        ui_path.write_text(ui_text, encoding="utf-8")
    info["version"] = new_version
    info_path.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    changelog = ROOT / "CHANGELOG.md"
    existing = changelog.read_text(encoding="utf-8")
    entry = f"## v{new_version}\n- Updated the offline GeoSite CN database from upstream release {release.get('tag_name')}.\n- CN root-domain records: {len(domains)}.\n\n"
    if existing.startswith("# Changelog\n"):
        existing = existing.replace("# Changelog\n\n", "# Changelog\n\n" + entry, 1)
    else:
        existing = "# Changelog\n\n" + entry + existing
    changelog.write_text(existing, encoding="utf-8")
    (ROOT / f"docs/RELEASE_NOTES_v{new_version}.md").write_text(
        f"# Timezone Manager Lite v{new_version}\n\n"
        f"- Refresh offline GeoSite CN domain data from MetaCubeX/meta-rules-dat release `{release.get('tag_name')}`.\n"
        f"- Source SHA-256: `{actual_sha}`.\n"
        f"- CN root-domain records: `{len(domains)}`.\n"
        "- No runtime network access added; database remains bundled and offline.\n",
        encoding="utf-8"
    )
    (ROOT / "reports/GEOSITE_UPSTREAM.md").write_text(
        "# GeoSite CN upstream snapshot\n\n"
        f"- Repository: https://github.com/MetaCubeX/meta-rules-dat\n"
        f"- Release tag: `{release.get('tag_name')}`\n"
        f"- Release name: `{release.get('name')}`\n"
        f"- Published at: `{release.get('published_at')}`\n"
        f"- Asset: `geosite.dat`\n"
        f"- Asset SHA-256: `{actual_sha}`\n"
        f"- Extracted CN root-domain records: `{len(domains)}`\n"
        f"- CN record counts by protobuf type: `{json.dumps(type_counts, sort_keys=True)}`.\n"
        f"- Known non-root records skipped: `{ignored_count}`.\n"
        "- Only type 2 (Domain/root suffix) is imported; known types 0, 1, and 3 are skipped. Unknown types stop the update for review.\n",
        encoding="utf-8"
    )
    return result

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    token = os.environ.get("GITHUB_TOKEN")
    request = urllib.request.Request(API_URL, headers={
        "User-Agent": "TimezoneManagerLite-GeoSiteCN-Updater/1.0",
        "Accept": "application/vnd.github+json",
        **({"Authorization": f"Bearer {token}"} if token else {})
    })
    with urllib.request.urlopen(request, timeout=60) as response:
        release = json.loads(response.read().decode("utf-8"))
    result = update_from_release(release, token, args.dry_run)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not args.dry_run and result["previous_packaged_file_changed"]:
        print("GeoSite CN data changed; version and changelog were updated.")
    elif not args.dry_run:
        print("GeoSite CN data is already current; no files changed.")

if __name__ == "__main__":
    main()
