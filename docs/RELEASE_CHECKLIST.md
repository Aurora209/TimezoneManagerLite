# Release checklist

- [ ] Bump `manifest.json` version.
- [ ] Update `CHANGELOG.md`, `docs/RELEASE_NOTES_*.md`, and tests.
- [ ] Run all four Node tests locally.
- [ ] Build the deterministic Chrome Store ZIP and SHA-256.
- [ ] Review permissions and inspect the ZIP contents.
- [ ] Merge to `main`.
- [ ] Create and push a matching `vX.Y.Z` tag.
- [ ] Review GitHub Release artifacts and checksums.
- [ ] Approve the protected `chrome-web-store-unlisted` environment.
- [ ] Check Chrome Web Store API upload and review status.
- [ ] After approval, test auto-update from the prior Store version.
