# Timezone Manager Lite v2.0.1

Independent offline domain classification for Chrome Manifest V3. No Clash/Mihomo dependency, no debugger API, no remote debugging port, and no network requests from the extension.

## Time-zone policy

1. User-defined domain rules (highest priority).
2. Built-in exceptions: `amazon.com`, `google.com`, `google.cn`, `google.com.hk` -> `America/Los_Angeles`; `baidu.com`, `deepseek.com` -> `Asia/Shanghai`.
3. China country-code / IDN suffixes (`.cn`, `.xn--fiqs8s`, `.xn--zfr164b`) -> `Asia/Shanghai`.
4. Offline China root-domain database (110,177 CN RootDomain records) -> `Asia/Shanghai`.
5. Unknown domains -> `America/Los_Angeles`.

Custom rules support suffix matching (apex + subdomains) and exact-host matching. Supported zones: `Asia/Shanghai` and `America/Los_Angeles`.

## Settings migration

Before switching from an unpacked build to the Chrome Web Store build:

1. Update the existing unpacked extension folder to v2.0.1 and click Reload at `chrome://extensions/`. Keep the same folder path so the unpacked extension ID and its existing storage remain unchanged.
2. Open the extension's Options page and choose **Export settings backup**.
3. Save the generated JSON file outside the extension folder.
4. Install the Chrome Web Store version after it is approved.
5. Open the Store version's Options page and choose **Import settings backup**.
6. Confirm the restored default zone, enable switch, China detection switch, and custom rules.
7. Only after verification, disable and remove the unpacked build.

The backup contains only the extension's settings and custom domain rules. It does not contain cookies, browsing history, page content, passwords, or proxy credentials. Import overwrites the Store build's current settings after confirmation.

## Local developer installation

1. Unzip the repository.
2. Open `chrome://extensions/`.
3. Enable Developer mode.
4. Click **Load unpacked** and select the repository root (the directory containing `manifest.json`).
5. Review Chrome's all-sites access warning. Automatic classification on all HTTP/HTTPS pages requires broad content-script matching.

## Tests

Requires Node.js 20+ and Python 3.11+ (Python is used for the GeoSite protobuf extractor tests and deterministic ZIP packaging).

```bash
node tests/test-core.cjs
node tests/test-domains.cjs
node tests/test-migration.cjs
python tests/test-geosite-parser.py
node tests/audit-source.cjs
python tools/package-extension.py --output dist/TimezoneManagerLite_2.0.1_ChromeStore.zip
```

## Chrome Web Store first publication

The Chrome Web Store API cannot create a new listing. The first item upload, listing details, privacy declarations, and Unlisted visibility must be completed manually in the Developer Dashboard. After the first item exists, GitHub Actions can upload and submit later versions through Chrome Web Store API v2.

See `docs/STORE_RELEASE.md`, `docs/STORE_LISTING.md`, `docs/PRIVACY_POLICY.md`, and `docs/GEOSITE_UPSTREAM_SYNC.md`.

## Limits

This modifies JavaScript `Date` / `Intl` in the page's MAIN world; it is not a browser-kernel time-zone change. Pages can detect or overwrite the patched objects. Workers, Service Workers, browser-internal pages, server-generated timestamps, and APIs with explicitly supplied time zones may not follow the simulation.

## GeoSite CN automatic upstream sync

The offline China-domain snapshot is generated from the `CN` category in the latest `MetaCubeX/meta-rules-dat` `geosite.dat` release. GitHub Actions checks upstream daily, verifies the GitHub release asset SHA-256, extracts and validates CN records, bumps the patch version if the data changes, and opens a review PR. No upstream fetch occurs in the extension runtime. See `docs/GEOSITE_UPSTREAM_SYNC.md`.

The whole project is licensed under GPL-3.0; see `LICENSE` and `THIRD_PARTY_NOTICES.md`.
