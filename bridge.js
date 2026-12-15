(function () {
  "use strict";
  if (!chrome.storage || !chrome.storage.local) return;

  const defaults = {
    enabled: true,
    defaultTimezone: "America/Los_Angeles",
    chinaDetectionEnabled: true,
    chinaTimezone: "Asia/Shanghai",
    customRules: []
  };

  const NativeZoneFormatter = Intl.DateTimeFormat;
  function validZone(zone) {
    if (typeof zone !== "string" || zone.length > 100 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)) return false;
    try { new NativeZoneFormatter("en-US", { timeZone: zone }); return true; } catch (_) { return false; }
  }
  function sanitize(value) {
    return {
      enabled: value.enabled !== false,
      defaultTimezone: validZone(value.defaultTimezone) ? value.defaultTimezone : "America/Los_Angeles",
      chinaDetectionEnabled: value.chinaDetectionEnabled !== false,
      chinaTimezone: validZone(value.chinaTimezone) ? value.chinaTimezone : "Asia/Shanghai",
      customRules: Array.isArray(value.customRules) ? value.customRules.slice(0, 500) : []
    };
  }

  function send(value) {
    try {
      const targetOrigin = location.origin === "null" ? "*" : location.origin;
      window.postMessage({
        __tzm_channel: "timezone-manager-lite-v2",
        config: sanitize(value)
      }, targetOrigin);
    } catch (_) {
      // The page remains on the independent built-in defaults.
    }
  }

  async function refresh() {
    try { send(await chrome.storage.local.get(defaults)); }
    catch (_) { send(defaults); }
  }

  refresh();
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && ["enabled", "defaultTimezone", "chinaDetectionEnabled", "chinaTimezone", "customRules"].some(key => changes[key])) {
      refresh();
    }
  });
})();
