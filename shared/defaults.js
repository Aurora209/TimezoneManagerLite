(function (root) {
  "use strict";
  const defaults = Object.freeze({
    enabled: true,
    defaultTimezone: "America/Los_Angeles",
    chinaDetectionEnabled: true,
    customRules: []
  });
  root.TZM_DEFAULTS = defaults;
  if (typeof module !== "undefined" && module.exports) module.exports = defaults;
})(globalThis);
