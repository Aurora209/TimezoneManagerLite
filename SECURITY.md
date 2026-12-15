# Security Review — Timezone Manager Lite v2.0.1

## Extension permissions and access
- Manifest permissions: `storage`, `activeTab`.
- Static content scripts match all HTTP and HTTPS pages because automatic per-domain behavior is the product's core feature.
- No `debugger`, `tabs`, `cookies`, `history`, `webRequest`, `proxy`, `scripting`, or `nativeMessaging` permission is declared.
- Chrome displays an all-sites access warning. This is expected and disclosed in the Store listing.

## Extension runtime data handling
- The extension reads the current frame's hostname to select a time-zone rule.
- Settings are stored in `chrome.storage.local`.
- Settings export/import includes only enable state, default time zone, China detection setting, and custom domain rules.
- No cookies, passwords, page content, form values, browsing history, or proxy credentials are collected or transmitted.
- The China-domain database is bundled with the extension.
- The extension runtime contains no `fetch`, XHR, WebSocket, EventSource, sendBeacon, remote scripts, or external CDN calls.
- No debugger API, remote debugging port, or Clash/Mihomo integration is used.

## GeoSite updater (GitHub Actions only)
- A scheduled GitHub Actions workflow downloads the upstream `geosite.dat` release asset and verifies its SHA-256 against the digest in the GitHub Releases API response.
- The updater uses `GITHUB_TOKEN` only for the GitHub API metadata request. It does not forward the token to the release asset download host.
- The downloaded database is parsed in CI, never by the browser extension.
- Only the CN category is extracted. The parser fails closed if CN is missing, duplicated, has unexpected protobuf domain types, or falls outside conservative record-count bounds.
- Updates are proposed as pull requests and are not auto-merged.
- CI/CD requires outbound internet access to GitHub. This does not add network access to the extension runtime.

## Page compatibility limitation
- Date / Intl are patched in the page's MAIN world. The page can detect or overwrite those objects. This is not a security boundary or a browser-kernel time-zone override.
- Workers, Service Workers, browser-internal pages, server-generated timestamps, and APIs with explicit time zones may not follow the simulation.

## CI/CD secrets
- Chrome Web Store OAuth credentials must be stored only as GitHub Environment secrets.
- The publishing job is gated by the protected `chrome-web-store-unlisted` environment.
- No Google credentials are included in the repository, extension package, or runtime.
