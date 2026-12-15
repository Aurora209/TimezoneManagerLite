# Changelog

## v2.0.1
- Set the first-install default time zone for unknown domains to `America/Los_Angeles`, matching the user's final operating policy.
- Added settings export/import for migration from unpacked installation to Chrome Web Store installation.
- Added Chrome Web Store icons, reproducible package tooling, CI tests, GitHub Release workflow, and gated Chrome Web Store API v2 publishing workflow.
- Added daily MetaCubeX GeoSite CN upstream checks with SHA-256 verification, a fail-closed protobuf extractor, review PRs, and post-merge release automation.
- Licensed the complete project under GPL-3.0 and preserved upstream GeoSite attribution.
- Preserved the v2.0.0 Date / Intl simulation core and independent offline China-domain matcher.

## v2.0.0
- Independent offline domain classification; removed Clash / Mihomo rule dependency.
- Built-in Amazon / Google / Baidu / DeepSeek rules.
- Offline China-domain snapshot and custom domain overrides.
