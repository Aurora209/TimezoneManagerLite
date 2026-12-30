# Timezone Manager Lite v0.0.4

- Compatibility fix: Cloudflare root domain and subdomains are excluded from both MAIN and ISOLATED content-script injection, regardless of user time-zone settings.
- Native mode preserves the browser's original time APIs. It does not disable or alter website verification.
- Existing Amazon, Google, China-domain and custom time-zone policies, settings backups, offline GeoSite CN data and release/update workflows remain unchanged.
- After updating, close existing Cloudflare tabs and open a new tab before testing normal sign-in; verify Amazon and other existing policies as well.
