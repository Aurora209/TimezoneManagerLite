# Changelog

## v0.0.5
- Updated the offline GeoSite CN database from upstream release latest.
- CN root-domain records: 108648.

## v0.0.4
- Preserve native browser time APIs on Cloudflare domains, including embedded cross-origin verification frames.
- Show native compatibility mode in the popup; retain all existing custom rules and settings.
- Add native-domain priority, boundary and frame-level regression tests.

## v0.0.3
- Updated the offline GeoSite CN database from upstream release latest.
- CN root-domain records: 108586.

## v0.0.2
- Add browser-supported IANA time zones for global, China-domain and custom website rules.
- Preserve existing built-in exceptions and settings backups.
- Add fractional-offset and daylight-saving regression tests.

## v0.0.1 — First GitHub release
- First formal GitHub distribution version.
- Independent offline domain classification with China domains mapped to Asia/Shanghai and the configured overseas/default policy mapped to America/Los_Angeles.
- Includes settings export/import, GPL-3.0 licensing, GeoSite CN attribution, automated tests, and GitHub-based upstream data review workflow.

## Pre-release development history
### v2.0.1 development candidate
- Added settings export/import, Chrome Web Store packaging, CI tests, GitHub Release workflow, and gated Chrome Web Store API publishing.
- Added daily MetaCubeX GeoSite CN checks with SHA-256 verification, fail-closed parsing, and review PRs.
- Licensed the complete project under GPL-3.0.

### v2.0.0 development milestone
- Removed Clash/Mihomo dependency.
- Added offline China-domain classification and custom overrides.
