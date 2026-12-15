# Chrome Web Store listing draft

## Name
Timezone Manager Lite

## Short description
Automatically simulates Beijing or Los Angeles time by website domain. Offline domain rules; no Clash dependency.

## Category
Productivity

## Visibility
Unlisted. Anyone with the listing URL may install it; it is not listed in public search. Unlisted items still go through the same policy review.

## Detailed description
Timezone Manager Lite applies a local JavaScript time-zone simulation based on the website's domain.

- China country-code domains and the bundled offline China-domain list use Asia/Shanghai.
- Amazon and Google built-in exceptions use America/Los_Angeles.
- Baidu and DeepSeek use Asia/Shanghai.
- Unknown websites use America/Los_Angeles by default.
- Add custom exact-host or domain-suffix rules for exceptions.
- Automatically observes America/Los_Angeles daylight-saving transitions through the IANA time-zone identifier.
- Works offline after installation. It does not read Clash/Mihomo settings or proxy status.

The extension modifies JavaScript Date and Intl behavior in the page's MAIN world. It does not change Windows time, IP location, server-side timestamps, or browser-kernel time zone. Workers and Service Workers may not follow the simulation.

## Single purpose
Apply a local JavaScript time-zone simulation to web pages according to the current host name.

## Permission justifications
- `storage`: save the user's enable switch, default time zone, China detection setting, and custom domain rules.
- `activeTab`: read the active tab URL after the user opens the extension popup, so the popup can show the current host's classification.
- All HTTP/HTTPS page matches: required to apply the domain-specific time-zone behavior automatically on any website. The extension reads only the current frame's hostname for classification.

## Support and privacy URLs (after repository creation)
- Support URL: `https://github.com/Aurora209/TimezoneManagerLite/issues`
- Privacy policy URL: `https://github.com/Aurora209/TimezoneManagerLite/blob/main/docs/PRIVACY_POLICY.md`

## Store assets still required
- 128x128 extension icon (included at `icons/icon128.png`).
- At least one clear screenshot of the installed extension popup and Options page. Capture from the final Chrome build; do not use mock browser UI.
- Support URL and privacy policy URL: use the public GitHub repository and `docs/PRIVACY_POLICY.md` after repository creation.
