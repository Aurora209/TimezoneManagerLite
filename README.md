# Timezone Manager Lite v0.0.4

Offline website-domain time-zone selection for Chrome and Firefox Manifest V3. No debugger API, no remote debugging port, and no extension-runtime network requests.

## Time-zone policy
Global defaults, China-domain defaults and custom website rules accept browser-supported IANA time zones. In the settings page, click the arrow to browse common zones, choose “浏览全部时区”, or type a city / IANA identifier such as Tokyo, Asia/Tokyo or Europe/London. Built-in exceptions remain unchanged.
0. Native compatibility exclusion (highest priority): cloudflare.com and its subdomains, including Cloudflare-hosted verification frames embedded in other sites. No time-zone script is injected on matching HTTP(S) frames; their own browser-native Date and Intl behavior remains unchanged.
1. User-defined domain rules (highest remaining priority).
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
python tests/test-firefox-package.py
node tests/audit-source.cjs
```

## Releases
Download the latest stable release from [GitHub Releases](https://github.com/Aurora209/TimezoneManagerLite/releases/latest). Windows users can use the [installation manager](windows-installer/README.md) to install, update or repair the Chrome extension in a fixed directory. Firefox uses a separate unsigned XPI for temporary testing. GitHub Actions builds packages from manifest.json. Chrome Web Store distribution is not currently used.

## GeoSite CN upstream sync
GitHub Actions checks MetaCubeX/meta-rules-dat daily, verifies the upstream asset SHA-256, extracts CN, and opens a review PR. The extension itself remains offline.

## Firefox
Firefox 128+ has a separate unsigned XPI build in GitHub Releases. Load it temporarily via `about:debugging#/runtime/this-firefox`. Restarting Firefox removes the temporary installation. Permanent installation in standard Firefox requires Mozilla signing; no signature is claimed. Shared JavaScript and settings remain offline. Actual Firefox runtime behavior requires browser testing. Windows manager provides a Firefox loading and download shortcut, not silent installation.
