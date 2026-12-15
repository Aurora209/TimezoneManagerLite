# Timezone Manager Lite v0.0.2

Independent offline domain classification for Chrome Manifest V3. No Clash/Mihomo dependency, no debugger API, no remote debugging port, and no extension-runtime network requests.

## Time-zone policy
Global and China-domain defaults and custom rules accept browser-supported IANA zones. Built-in exceptions remain unchanged.
1. User-defined domain rules (highest priority).
2. Built-in exceptions: Amazon and Google -> America/Los_Angeles; Baidu and DeepSeek -> Asia/Shanghai.
3. China country-code / IDN suffixes -> Asia/Shanghai.
4. Offline GeoSite CN database -> Asia/Shanghai.
5. Unknown domains -> America/Los_Angeles.

## Settings migration
Export settings from the current unpacked extension before moving it to the fixed installation folder. Import the JSON backup in the new folder to restore enable state, default time zones, China detection and custom rules. The backup excludes cookies, history and page content.

## Tests
```bash
node tests/test-core.cjs
node tests/test-domains.cjs
node tests/test-migration.cjs
python tests/test-geosite-parser.py
node tests/audit-source.cjs
```

## Releases
The first intended Chrome Web Store version is 0.0.1 (Unlisted). The earlier v2.0.1 GitHub Release is a pre-launch build artifact, not the Store submission version. GitHub Actions builds packages from the version in manifest.json.

## GeoSite CN upstream sync
GitHub Actions checks MetaCubeX/meta-rules-dat daily, verifies the upstream asset SHA-256, extracts CN, and opens a review PR. The extension itself remains offline.
