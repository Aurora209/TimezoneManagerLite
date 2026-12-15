# Release checklist

- Confirm manifest version, source metadata, changelog and matching release notes.
- Run CI: Date/Intl, domain rules, migration, GeoSite parser, Firefox package and security tests.
- Build Chrome ZIP, unsigned Firefox XPI, Windows manager EXE and SHA-256 files.
- Verify GitHub Release assets and checksums; confirm the latest stable tag.
- Test Chrome installation, settings migration, updates, repair and rollback on Windows.
- Test Firefox temporary loading and actual website time-zone behavior; unsigned XPI is not a permanent installation.
