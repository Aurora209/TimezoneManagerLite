(function (root) {
  "use strict";
  const defaults = Object.freeze({
    enabled: true,
    defaultTimezone: "America/Los_Angeles",
    chinaDetectionEnabled: true,
    chinaTimezone: "Asia/Shanghai",
    customRules: []
  });
  root.TZM_DEFAULTS = defaults;
  if (typeof module !== "undefined" && module.exports) module.exports = defaults;
})(globalThis);
