(function () {
  "use strict";
  if (!location || !/^https?:$/.test(location.protocol)) return;
  if (!globalThis.TZMCore || !globalThis.TZMDomains || !globalThis.TZM_CHINA_DOMAIN_DATA) return;
  // Defense in depth: never install wrappers in a native-compatibility frame,
  // even if the manifest exclusion does not cover a normalized hostname.
  if (globalThis.TZMDomains.isNativeHost(location.hostname)) return;
  if (globalThis.__TZM_MAIN_INSTALLED__) return;
  Object.defineProperty(globalThis, "__TZM_MAIN_INSTALLED__", { value: true, configurable: false });

  let config = {
    enabled: true,
    defaultTimezone: "America/Los_Angeles",
    chinaDetectionEnabled: true,
    chinaTimezone: "Asia/Shanghai",
    customRules: []
  };

  function apply() {
    if (config.enabled === false) {
      globalThis.TZMCore.restore();
      return;
    }
    const result = globalThis.TZMDomains.resolve(location.hostname, config);
    if (!result.timezone) globalThis.TZMCore.restore();
    else globalThis.TZMCore.apply(result.timezone);
  }

  function onConfigMessage(event) {
    if (event.source !== window || !event.data || event.data.__tzm_channel !== "timezone-manager-lite-v2") return;
    const next = event.data.config;
    if (!next || typeof next !== "object") return;
    config = {
      enabled: next.enabled !== false,
      defaultTimezone: globalThis.TZMDomains.validZone(next.defaultTimezone) ? next.defaultTimezone : "America/Los_Angeles",
      chinaDetectionEnabled: next.chinaDetectionEnabled !== false,
      chinaTimezone: globalThis.TZMDomains.validZone(next.chinaTimezone) ? next.chinaTimezone : "Asia/Shanghai",
      customRules: Array.isArray(next.customRules) ? next.customRules.slice(0, 500) : []
    };
    apply();
  }

  window.addEventListener("message", onConfigMessage, false);
  apply();
})();
