# Release checklist

- [ ] Confirm manifest.json version.
- [ ] Update CHANGELOG, matching release notes, and tests.
- [ ] Run Date/Intl, domain, migration, GeoSite parser and security tests.
- [ ] Build deterministic Chrome Store ZIP and SHA-256.
- [ ] Review permissions and package contents.
- [ ] Merge to main and create matching vX.Y.Z tag.
- [ ] Review GitHub Release assets and checksum.
- [ ] Approve protected chrome-web-store-unlisted environment.
- [ ] Check Chrome Web Store upload and Google review status.
- [ ] Test automatic update from the previous Store version.
