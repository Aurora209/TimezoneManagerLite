# Chrome Web Store listing draft

First Chrome Web Store version: **0.0.1**. Visibility: **Unlisted**.

## Name
Timezone Manager Lite

## Short description
Automatically simulates Beijing or Los Angeles time by website domain. Offline domain rules with selectable IANA time zones.

## Detailed description
Timezone Manager Lite applies a local JavaScript time-zone simulation based on the website's domain.
- China country-code domains and bundled offline CN domains use Asia/Shanghai.
- Amazon and Google built-in exceptions use America/Los_Angeles.
- Baidu and DeepSeek use Asia/Shanghai.
- Unknown websites default to America/Los_Angeles.
- User-defined exact-host and suffix rules override automatic classification.
- Los Angeles daylight-saving transitions are handled by the IANA time-zone identifier.
- Global, China-domain and custom website settings can use browser-supported IANA time zones.
- The extension works offline after installation; website classification is performed locally from bundled rules and the offline CN domain database.

The extension modifies JavaScript Date and Intl in the page MAIN world. It does not change Windows time, IP location, server-side timestamps or the browser-kernel time zone. Workers and Service Workers may not follow the simulation.

## Permission justifications
- storage: save extension settings and custom domain rules.
- activeTab: show the current tab's host and classification in the popup.
- HTTP/HTTPS content-script matches: apply automatic domain-specific time-zone behavior on websites.
