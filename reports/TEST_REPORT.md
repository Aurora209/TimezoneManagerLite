# v2.0.1 Validation Report

## Local automated checks
- Date / Intl regression: `node tests/test-core.cjs`
- Independent domain rules: `node tests/test-domains.cjs`
- Settings export/import: `node tests/test-migration.cjs`
- GeoSite protobuf extraction parser: `python tests/test-geosite-parser.py`
- Static manifest/security checks: `node tests/audit-source.cjs`

## Verified upstream snapshot
The user's supplied `geosite.dat` SHA-256 is `346e6ea9fe56ad1d72d5b1b9a91cd849fdfae705c09c4c2619e283d53e7fbf4d`. This exactly matches the `geosite.dat` release asset digest reported by the MetaCubeX/meta-rules-dat `latest` release published 2026-12-14. The extractor returns 110,177 CN Domain (type 2) records.

## GitHub Actions
- Daily upstream check downloads and verifies the latest asset.
- A changed CN dataset produces a version-bumped pull request; no auto-merge.
- Merging the reviewed PR runs tests, creates a GitHub Release, and optionally submits to Chrome Web Store behind an approval environment.

## Required manual checks
- First push the repository to `Aurora209/TimezoneManagerLite`.
- Enable GitHub Actions.
- Configure the `chrome-web-store-unlisted` environment and its secrets after the first Chrome Web Store item exists.
- Complete the first Unlisted listing and Google review manually.
- After the Store version is approved, test automatic update from the unpacked v2.0.1 installation after importing settings.

## Not claimed
The repository has not yet been pushed by the user to GitHub, the Chrome Web Store item has not yet been created, and Google has not reviewed or approved the extension. Those steps require the owner's GitHub and Chrome Web Store accounts.
