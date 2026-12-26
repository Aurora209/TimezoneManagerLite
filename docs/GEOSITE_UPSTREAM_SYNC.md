# GeoSite CN upstream synchronization

## Source

The offline CN domain snapshot is generated from the `CN` category in the official `MetaCubeX/meta-rules-dat` latest release asset:

- API: `https://api.github.com/repos/MetaCubeX/meta-rules-dat/releases/latest`
- Asset: `geosite.dat`
- Download: the `browser_download_url` reported by the release API.
- Integrity: GitHub's release asset `digest` field (`sha256:...`) is checked before parsing.
- License and attribution: GPL-3.0; see root `LICENSE` and `THIRD_PARTY_NOTICES.md`.

The current source asset is also the same file the user originally supplied: SHA-256 `346e6ea9fe56ad1d72d5b1b9a91cd849fdfae705c09c4c2619e283d53e7fbf4d`, with 110,177 CN Domain (type 2) records.

## Scheduled process

`.github/workflows/update-geosite-cn.yml` checks upstream once daily and on manual dispatch. The runner downloads the source only during CI; the extension itself never downloads or contacts the upstream.

`tools/update-geosite-cn.py`:
1. Fetches the latest release metadata.
2. Downloads `geosite.dat`.
3. Verifies SHA-256 against the release asset digest.
4. Parses the protobuf GeoSiteList and extracts only category `cn`.
5. Imports only Domain (type 2) suffix records. Known Plain (0), Regex (1), and Full/exact (3) records are counted and skipped so their semantics are not broadened; unknown types, missing root records, and malformed data fail closed for human review. The workflow reports type counts and skipped records.
6. Normalizes, deduplicates, sorts, and validates the domain list.
7. If the extracted database changed, updates the bundled data, source metadata, patch version, changelog, and release notes.
8. The workflow opens or updates a pull request. It never auto-merges.

After a maintainer reviews and merges the PR, `release-after-geosite-update.yml` runs the full tests, creates a GitHub Release with the Chrome ZIP, unsigned Firefox XPI and Windows manager. Optional future Chrome Web Store submission is disabled unless explicitly configured. Store submission is gated by the protected `chrome-web-store-unlisted` environment and `CWS_PUBLISH_ENABLED=true`.

## Operational safety

- No network access is added to extension runtime.
- No downloaded data is published without hash verification and a pull-request review.
- Large or structurally unexpected source changes fail closed.
- The Chrome Web Store listing visibility is configured manually as Unlisted in the Developer Dashboard; the API workflow does not change visibility.
