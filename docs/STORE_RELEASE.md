# GitHub + Chrome Web Store release setup

## 0. Resolve the source/data license
The bundled CN domain database is derived from GeoSite CN distributed by MetaCubeX/meta-rules-dat under GPL-3.0. Review `THIRD_PARTY_NOTICES.md` and `LICENSE_DECISION_REQUIRED.md`. The project owner must choose the license for original project code before public publication.

## 1. Create the GitHub repository
Create an empty **public** repository named `TimezoneManagerLite` under the intended GitHub owner. Do not add a README, license, or .gitignore during creation; this prepared source tree already contains the project files.

## 2. Push the prepared repository
Upload/push all files in this repository bundle to the default branch `main`. Confirm `.github/workflows/ci.yml` appears under Actions.

## 3. Initial Chrome Web Store item (manual, one time)
The Chrome Web Store API v2 cannot create a new item. In the Developer Dashboard:
1. Ensure the Google developer account has 2-Step Verification enabled.
2. Create the first item by uploading `dist/TimezoneManagerLite_2.0.1_ChromeStore.zip` from the GitHub Actions artifact or GitHub Release.
3. Complete Store listing, Privacy, and Distribution tabs.
4. Set visibility to **Unlisted** and save.
5. Submit the first version for review.
6. Record the 32-character extension ID and publisher ID after the item exists.

Unlisted means the item is not listed in public search, but anyone with its listing URL can install it. Unlisted items still undergo the same policy review as Public items.

## 4. Configure Chrome Web Store API v2 credentials
In Google Cloud:
1. Enable the Chrome Web Store API.
2. Configure OAuth consent.
3. Create an OAuth client and obtain a refresh token with scope `https://www.googleapis.com/auth/chromewebstore`.
4. Use the Google account that owns the Chrome Web Store item.

Add these **Environment secrets** to GitHub Environment `chrome-web-store-unlisted`:
- `CWS_PUBLISHER_ID`
- `CWS_EXTENSION_ID`
- `CWS_CLIENT_ID`
- `CWS_CLIENT_SECRET`
- `CWS_REFRESH_TOKEN`

Add repository variable `CWS_PUBLISH_ENABLED=true` only after the first Store item is created and the secrets are validated.

## 5. Protect the publishing environment
In GitHub repository Settings → Environments:
1. Create environment `chrome-web-store-unlisted`.
2. Configure required reviewers (yourself or a trusted reviewer) if available on the repository plan.
3. Keep the publish job gated by this environment. A release tag builds and creates a GitHub Release; the Store publish job waits for environment approval.

## 6. Release a later version
1. Update `manifest.json` version (must be greater than the currently published version).
2. Update CHANGELOG and tests.
3. Merge to main.
4. Create and push a tag, for example `v2.0.2`.
5. CI runs tests, builds the Store ZIP, computes SHA-256, and creates a GitHub Release.
6. If `CWS_PUBLISH_ENABLED=true`, the gated job uploads through Chrome Web Store API v2 and submits the new revision for review.
7. Chrome distributes approved updates automatically to users.

The workflow does not change item visibility. Set Unlisted manually in the Developer Dashboard before enabling automated publishing.

## 7. Required GitHub Environment secrets and API details
The workflow uses the current Chrome Web Store API v2 endpoints:
- OAuth refresh: `https://oauth2.googleapis.com/token`
- Upload: `POST https://chromewebstore.googleapis.com/upload/v2/publishers/{publisherId}/items/{extensionId}:upload`
- Status: `GET https://chromewebstore.googleapis.com/v2/publishers/{publisherId}/items/{extensionId}:fetchStatus`
- Publish: `POST https://chromewebstore.googleapis.com/v2/publishers/{publisherId}/items/{extensionId}:publish`

No Google credentials are included in the repository, ZIP, or extension runtime.


## GeoSite CN maintenance after publication

The scheduled `Update GeoSite CN` workflow checks the upstream `MetaCubeX/meta-rules-dat` latest release daily. It verifies the asset SHA-256 and opens a pull request only when the extracted CN data changes. The PR increments the extension patch version and updates the changelog and release notes. A maintainer reviews and merges it. The `Release after GeoSite CN update` workflow then builds the package, creates a GitHub Release, and (if enabled) submits the Store revision for review through the protected Unlisted environment. The extension itself remains offline and never contacts MetaCubeX.
