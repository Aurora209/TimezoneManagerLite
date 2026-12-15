# Privacy Policy — Timezone Manager Lite

Last updated: 2026-12-15

Timezone Manager Lite is a local-only browser extension for Chrome and Firefox.

## Information processed
The extension reads the hostname of the current HTTP or HTTPS frame to select a time-zone rule. It stores only these settings in local browser extension storage:
- Whether time-zone simulation is enabled.
- The default time zone and China-domain default time zone.
- Whether China-domain detection is enabled.
- User-defined domain rules.

## Information not collected
The extension does not collect, sell, transmit, or share browsing history, page content, form data, passwords, cookies, authentication tokens, precise location, or proxy credentials. It does not use analytics, advertising, remote scripts, or external network services.

## Local settings backup
If the user chooses Export settings backup, the extension creates a JSON file containing only the settings listed above. The file is saved locally by the browser. Importing a backup overwrites the extension's local settings after confirmation.

## Permissions
The `storage` permission stores settings locally. The `activeTab` permission is used when the user opens the popup to show the current tab's hostname and classification. Content scripts are matched to HTTP/HTTPS pages so the extension can apply the selected time zone automatically. The extension reads the hostname only; it does not inspect page content.

## Limitations
The extension patches JavaScript Date and Intl in the page's MAIN world. It does not change the operating system time zone or browser kernel time zone. Websites may detect or override the patch; Worker and Service Worker contexts may not follow it.

## Contact
For privacy questions or support, use the [GitHub issue tracker](https://github.com/Aurora209/TimezoneManagerLite/issues).

The separate Windows installation manager contacts GitHub to check and download releases. This does not add network requests to the browser extension.
