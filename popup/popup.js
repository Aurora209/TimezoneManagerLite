(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  let activeTab = null;
  let settings = null;

  function zoneLabel(zone) {
    if (zone === "America/Los_Angeles") return "America/Los_Angeles · 洛杉矶";
    if (zone === "Asia/Shanghai") return "Asia/Shanghai · 北京时间";
    return zone || "未设置";
  }

  async function render(host) {
    const result = globalThis.TZMDomains.resolve(host, settings);
    const labels = {
      native: ["原生兼容模式", "gray"],
      custom: ["自定义规则", "purple"],
      overseas: ["内置海外网站", "blue"],
      china: ["中国网站", "green"],
      default: ["默认时区", "gray"]
    };
    const [label, kind] = labels[result.category] || ["域名识别", "gray"];
    $("categoryBadge").textContent = settings.enabled ? label : "已暂停";
    $("categoryBadge").className = "badge " + (settings.enabled ? kind : "gray");
    $("timezone").textContent = settings.enabled && result.category !== "native" ? zoneLabel(result.timezone) : "浏览器原生时区";
    $("ruleDetail").textContent = result.reason + (result.matchedDomain ? " · 匹配：" + result.matchedDomain : "");
  }

  async function init() {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeTab = tabs && tabs[0] ? tabs[0] : null;
    let host = "当前页面不可读取";
    let supported = false;
    try {
      const current = new URL(activeTab.url);
      supported = current.protocol === "http:" || current.protocol === "https:";
      host = supported ? current.hostname : "此页面不支持（仅 HTTP/HTTPS）";
    } catch (_) {}
    $("hostname").textContent = host;
    settings = await chrome.storage.local.get(globalThis.TZM_DEFAULTS);
    $("enabled").checked = settings.enabled !== false;
    $("defaultSummary").textContent = zoneLabel(settings.defaultTimezone);
    $("chinaSummary").textContent = zoneLabel(settings.chinaTimezone || "Asia/Shanghai");
    if (supported) await render(host);
    else {
      $("categoryBadge").textContent = "不适用";
      $("categoryBadge").className = "badge gray";
      $("timezone").textContent = "Windows 系统时区";
      $("ruleDetail").textContent = "扩展只处理 HTTP/HTTPS 页面。";
    }
  }

  $("enabled").addEventListener("change", async event => {
    settings.enabled = event.target.checked;
    await chrome.storage.local.set({ enabled: settings.enabled });
    try { await render(new URL(activeTab.url).hostname); } catch (_) {}
  });
  $("openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());
  init().catch(() => { $("hostname").textContent = "无法读取当前页面"; });
})();
