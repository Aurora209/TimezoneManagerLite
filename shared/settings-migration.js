(function (root) {
  "use strict";
  const SCHEMA = "timezone-manager-lite-settings";
  const SCHEMA_VERSION = 1;

  function normalizeSettings(value, domains) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Settings object is missing or invalid.");
    }
    if (typeof value.enabled !== "boolean") throw new Error("Invalid enabled setting.");
    if (!domains.validZone(value.defaultTimezone)) throw new Error("Invalid default timezone.");
    if (typeof value.chinaDetectionEnabled !== "boolean") throw new Error("Invalid China detection setting.");
    if (!Array.isArray(value.customRules) || value.customRules.length > 500) {
      throw new Error("Custom rule list is invalid or exceeds 500 rules.");
    }
    if (value.chinaTimezone !== undefined && !domains.validZone(value.chinaTimezone)) throw new Error("Invalid China timezone.");
    const rules = value.customRules.map(rule => domains.normalizeRule(rule));
    if (rules.some(rule => !rule)) throw new Error("The backup contains an invalid custom domain rule.");
    return {
      enabled: value.enabled,
      defaultTimezone: value.defaultTimezone,
      chinaDetectionEnabled: value.chinaDetectionEnabled,
      ...(value.chinaTimezone === undefined ? {} : {chinaTimezone: value.chinaTimezone}),
      customRules: rules
    };
  }

  function createExport(settings, extensionVersion, now, domains) {
    return {
      schema: SCHEMA,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: (now || new Date()).toISOString(),
      sourceExtensionVersion: String(extensionVersion || "unknown"),
      settings: normalizeSettings(settings, domains)
    };
  }

  function parseImport(text, domains) {
    if (typeof text !== "string" || text.length > 1024 * 1024) {
      throw new Error("Backup file is empty or larger than 1 MB.");
    }
    let data;
    try { data = JSON.parse(text); }
    catch (_) { throw new Error("Backup file is not valid JSON."); }
    if (!data || data.schema !== SCHEMA || data.schemaVersion !== SCHEMA_VERSION) {
      throw new Error("Unsupported backup format or schema version.");
    }
    return normalizeSettings(data.settings, domains);
  }

  const api = { SCHEMA, SCHEMA_VERSION, normalizeSettings, createExport, parseImport };
  root.TZMSettingsMigration = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
