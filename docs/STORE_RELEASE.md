# GitHub + Chrome Web Store release setup

## First Chrome Web Store item
The intended first Store version is **0.0.1**. The earlier GitHub Release v2.0.1 is a pre-launch build artifact and must not be uploaded to the Store.

1. Open the Chrome Web Store Developer Dashboard.
2. Create the first item by uploading `dist/TimezoneManagerLite_0.0.1_ChromeStore.zip`.
3. Complete Store listing, Privacy, and Distribution tabs.
4. Set visibility to **Unlisted** and submit for review.
5. Record the extension ID and publisher ID after the item exists.

Unlisted means the item is not listed in public search, but anyone with the listing URL may install it. It still requires Google review.

## Automated future releases
1. Update manifest.json to a version greater than the currently published version.
2. Update CHANGELOG and add matching docs/RELEASE_NOTES_vX.Y.Z.md.
3. Merge to main and create a matching vX.Y.Z tag.
4. GitHub Actions runs tests, builds the Store ZIP and SHA-256, and creates a GitHub Release.
5. After configuring the protected chrome-web-store-unlisted environment and CWS secrets, the workflow uploads and submits the revision for Google review.
6. Chrome distributes approved updates automatically.

## GeoSite CN updates
The scheduled workflow downloads MetaCubeX/meta-rules-dat geosite.dat, verifies its SHA-256, extracts only CN, and opens a review PR. Merging the reviewed PR increments the patch version and triggers a release build. The extension itself never contacts the upstream.
