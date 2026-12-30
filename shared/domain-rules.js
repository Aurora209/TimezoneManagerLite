(function (root) {
  "use strict";

  const NativeZoneFormatter = Intl.DateTimeFormat;
  function validZone(zone) {
    if (typeof zone !== "string" || zone.length > 100 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)) return false;
    try { new NativeZoneFormatter("en-US", { timeZone: zone }); return true; } catch (_) { return false; }
  }
  const VALID_ZONES = new Set(["Asia/Shanghai", "America/Los_Angeles", "UTC", "Asia/Kathmandu", ...Intl.supportedValuesOf("timeZone")]);
  const CHINA_SUFFIXES = ["cn", "xn--fiqs8s", "xn--zfr164b"];

  // These are independent, built-in exceptions and are evaluated before the country-domain database.
  // Keep the four user-validated sites: Amazon/Google => Los Angeles; Baidu/DeepSeek => Beijing.
  const BUILTIN_RULES = [
    { domain: "amazon.com", match: "suffix", timezone: "America/Los_Angeles", label: "Amazon" },
    { domain: "google.com", match: "suffix", timezone: "America/Los_Angeles", label: "Google" },
    { domain: "google.cn", match: "suffix", timezone: "America/Los_Angeles", label: "Google China exception" },
    { domain: "google.com.hk", match: "suffix", timezone: "America/Los_Angeles", label: "Google Hong Kong exception" },
    { domain: "baidu.com", match: "suffix", timezone: "Asia/Shanghai", label: "Baidu" },
    { domain: "deepseek.com", match: "suffix", timezone: "Asia/Shanghai", label: "DeepSeek" }
  ];

  function normalizeHost(host) {
    let value = String(host || "").trim().toLowerCase().replace(/\.$/, "");
    if (!value) return "";
    try {
      if (value.includes("://")) value = new URL(value).hostname;
      else if (/[\s/?#@]/.test(value)) value = new URL("https://" + value).hostname;
      else value = new URL("https://" + value).hostname;
    } catch (_) {
      return "";
    }
    return value.toLowerCase().replace(/\.$/, "");
  }

  function normalizeRule(rule) {
    if (!rule || typeof rule !== "object") return null;
    const domain = normalizeHost(rule.domain);
    const timezone = String(rule.timezone || "");
    const match = rule.match === "exact" ? "exact" : "suffix";
    if (!domain || !validZone(timezone) || domain.includes(":")) return null;
    return { domain, match, timezone };
  }

  function suffixMatch(host, suffix) {
    const value = normalizeHost(suffix);
    if (!host || !value) return false;
    return host === value || host.endsWith("." + value);
  }

  // Native compatibility exceptions are evaluated independently of user settings.
  function isNativeHost(host) {
    return suffixMatch(normalizeHost(host), "cloudflare.com");
  }

  function ruleMatches(host, rule) {
    return rule.match === "exact" ? host === rule.domain : suffixMatch(host, rule.domain);
  }

  function buildLineIndex(text, expectedCount) {
    if (typeof text !== "string" || !Number.isInteger(expectedCount) || expectedCount < 1) {
      throw new Error("Offline China-domain database is missing or invalid");
    }
    const starts = new Uint32Array(expectedCount);
    let start = 0;
    let lineNumber = 0;
    for (let i = 0; i <= text.length; i++) {
      if (i === text.length || text.charCodeAt(i) === 10) {
        if (lineNumber >= expectedCount) throw new Error("China-domain database line count exceeds metadata");
        starts[lineNumber++] = start;
        start = i + 1;
      }
    }
    if (lineNumber !== expectedCount) throw new Error("China-domain database line count does not match metadata");
    return { text, starts, count: lineNumber };
  }

  function compareLine(index, lineNumber, candidate) {
    const start = index.starts[lineNumber];
    const end = lineNumber + 1 < index.count ? index.starts[lineNumber + 1] - 1 : index.text.length;
    const lineLength = end - start;
    const compareLength = Math.min(lineLength, candidate.length);
    for (let i = 0; i < compareLength; i++) {
      const a = index.text.charCodeAt(start + i);
      const b = candidate.charCodeAt(i);
      if (a !== b) return a < b ? -1 : 1;
    }
    if (lineLength === candidate.length) return 0;
    return lineLength < candidate.length ? -1 : 1;
  }

  function binarySearch(index, candidate) {
    let low = 0;
    let high = index.count - 1;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      const comparison = compareLine(index, mid, candidate);
      if (comparison === 0) return true;
      if (comparison < 0) low = mid + 1;
      else high = mid - 1;
    }
    return false;
  }

  let cachedChinaIndex = null;
  function chinaDatabaseMatch(host) {
    if (!root.TZM_CHINA_DOMAIN_DATA || !root.TZM_CHINA_DOMAIN_COUNT) return false;
    if (!cachedChinaIndex) {
      cachedChinaIndex = buildLineIndex(root.TZM_CHINA_DOMAIN_DATA, root.TZM_CHINA_DOMAIN_COUNT);
    }
    let candidate = host;
    while (candidate) {
      if (binarySearch(cachedChinaIndex, candidate)) return candidate;
      const dot = candidate.indexOf(".");
      if (dot < 0) break;
      candidate = candidate.slice(dot + 1);
    }
    return null;
  }

  function chinaSuffixMatch(host) {
    for (const suffix of CHINA_SUFFIXES) {
      if (suffixMatch(host, suffix)) return suffix;
    }
    return null;
  }

  function resolve(host, settings) {
    const normalized = normalizeHost(host);
    const config = settings && typeof settings === "object" ? settings : {};
    const defaultTimezone = validZone(config.defaultTimezone) ? config.defaultTimezone : "America/Los_Angeles";
    const customRules = Array.isArray(config.customRules) ? config.customRules : [];

    if (!normalized) {
      return { host: "", timezone: defaultTimezone, category: "default", reason: "无法识别域名，使用默认时区", matchedDomain: null };
    }

    if (isNativeHost(normalized)) {
      return { host: normalized, timezone: null, category: "native", reason: "兼容性排除：保留浏览器原生时区", matchedDomain: "cloudflare.com" };
    }

    // Last-added user rule wins if duplicate domains were imported.
    for (let i = customRules.length - 1; i >= 0; i--) {
      const rule = normalizeRule(customRules[i]);
      if (rule && ruleMatches(normalized, rule)) {
        return { host: normalized, timezone: rule.timezone, category: "custom", reason: "命中用户自定义规则", matchedDomain: rule.domain, match: rule.match };
      }
    }

    for (const rule of BUILTIN_RULES) {
      if (ruleMatches(normalized, rule)) {
        return { host: normalized, timezone: rule.timezone, category: rule.timezone === "America/Los_Angeles" ? "overseas" : "china", reason: "命中内置网站规则：" + rule.label, matchedDomain: rule.domain };
      }
    }

    if (config.chinaDetectionEnabled !== false) {
      const suffix = chinaSuffixMatch(normalized);
      if (suffix) {
        return { host: normalized, timezone: validZone(config.chinaTimezone) ? config.chinaTimezone : "Asia/Shanghai", category: "china", reason: "中国国家/地区域名后缀自动识别", matchedDomain: "." + suffix };
      }
      const matched = chinaDatabaseMatch(normalized);
      if (matched) {
        return { host: normalized, timezone: validZone(config.chinaTimezone) ? config.chinaTimezone : "Asia/Shanghai", category: "china", reason: "命中离线中国域名数据库", matchedDomain: matched };
      }
    }

    return { host: normalized, timezone: defaultTimezone, category: "default", reason: "未命中已知域名，使用默认时区", matchedDomain: null };
  }

  const api = {
    VALID_ZONES: Array.from(VALID_ZONES),
    validZone,
    CHINA_SUFFIXES: CHINA_SUFFIXES.slice(),
    BUILTIN_RULES: BUILTIN_RULES.map(rule => Object.assign({}, rule)),
    normalizeHost,
    normalizeRule,
    suffixMatch,
    isNativeHost,
    chinaDatabaseMatch(host) { const normalized = normalizeHost(host); return normalized ? chinaDatabaseMatch(normalized) : null; },
    resolve
  };
  root.TZMDomains = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
