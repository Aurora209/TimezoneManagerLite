(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  let settings = null;

  function message(text, error, target) {
    const node = $(target || "message");
    node.textContent = text;
    node.className = error ? "message error" : "message success";
  }

  function cleanSettings(value) {
    return {
      enabled: value.enabled !== false,
      defaultTimezone: globalThis.TZMDomains.validZone(value.defaultTimezone) ? value.defaultTimezone : "America/Los_Angeles",
      chinaDetectionEnabled: value.chinaDetectionEnabled !== false,
      chinaTimezone: globalThis.TZMDomains.validZone(value.chinaTimezone) ? value.chinaTimezone : "Asia/Shanghai",
      customRules: Array.isArray(value.customRules) ? value.customRules.map(globalThis.TZMDomains.normalizeRule).filter(Boolean).slice(0, 500) : []
    };
  }

  async function persist() {
    settings = cleanSettings(settings);
    await chrome.storage.local.set(settings);
  }

  function renderRules() {
    const container = $("customRules");
    container.textContent = "";
    if (!settings.customRules.length) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "暂无自定义规则。内置 Amazon、Google、百度和 DeepSeek 规则仍然有效。";
      container.append(empty);
      return;
    }
    settings.customRules.forEach((rule, index) => {
      const row = document.createElement("div");
      row.className = "custom-row";
      const info = document.createElement("div");
      info.className = "custom-info";
      const domain = document.createElement("strong");
      domain.textContent = rule.domain;
      const detail = document.createElement("small");
      detail.textContent = (rule.match === "exact" ? "精确匹配" : "后缀匹配") + " · " + rule.timezone;
      info.append(domain, detail);
      const remove = document.createElement("button");
      remove.className = "remove";
      remove.type = "button";
      remove.textContent = "删除";
      remove.addEventListener("click", async () => {
        settings.customRules.splice(index, 1);
        await persist();
        renderRules();
        message("已删除域名规则。", false, "ruleMessage");
      });
      row.append(info, remove);
      container.append(row);
    });
  }

  async function load() {
    settings = cleanSettings(await chrome.storage.local.get(globalThis.TZM_DEFAULTS));
    $("enabled").checked = settings.enabled;
    $("defaultTimezone").value = settings.defaultTimezone;
    $("chinaTimezone").value = settings.chinaTimezone || "Asia/Shanghai";
    $("defaultSummary").textContent = settings.defaultTimezone;
    $("chinaSummary").textContent = settings.chinaTimezone || "Asia/Shanghai";
    $("chinaDetectionEnabled").checked = settings.chinaDetectionEnabled;
    $("domainCount").textContent = Number(globalThis.TZM_CHINA_DOMAIN_COUNT || 0).toLocaleString("en-US");
    renderRules();
  }

  $("saveSettings").addEventListener("click", async () => {
    try {
      settings.enabled = $("enabled").checked;
      if (!globalThis.TZMDomains.validZone($("defaultTimezone").value) || !globalThis.TZMDomains.validZone($("chinaTimezone").value)) throw new Error("请输入有效的 IANA 时区。");
      settings.defaultTimezone = $("defaultTimezone").value;
      settings.chinaTimezone = $("chinaTimezone").value;
      settings.chinaDetectionEnabled = $("chinaDetectionEnabled").checked;
      await persist();
      $("defaultSummary").textContent = settings.defaultTimezone;
      $("chinaSummary").textContent = settings.chinaTimezone;
      message("设置已保存。已打开的网页会收到更新；如个别页面未更新，请刷新。", false);
    } catch (error) {
      message(error.message || "保存失败", true);
    }
  });

  $("addRule").addEventListener("click", async () => {
    try {
      const domain = globalThis.TZMDomains.normalizeHost($("domainInput").value);
      if (!domain) throw new Error("请输入有效域名或网址。");
      const rule = globalThis.TZMDomains.normalizeRule({
        domain,
        match: $("matchInput").value,
        timezone: $("timezoneInput").value
      });
      if (!rule) throw new Error("规则无效，请检查域名和时区。");
      settings.customRules = settings.customRules.filter(item => !(item.domain === rule.domain && item.match === rule.match));
      settings.customRules.push(rule);
      await persist();
      $("domainInput").value = "";
      renderRules();
      message("规则已添加。自定义规则优先于内置规则和中国域名数据库。", false, "ruleMessage");
    } catch (error) {
      message(error.message || "添加规则失败", true, "ruleMessage");
    }
  });


  $("exportSettings").addEventListener("click", () => {
    try {
      const payload = globalThis.TZMSettingsMigration.createExport(
        settings,
        chrome.runtime.getManifest().version,
        new Date(),
        globalThis.TZMDomains
      );
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      anchor.href = url;
      anchor.download = "TimezoneManagerLite-settings-" + stamp + ".json";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      message("设置备份已导出。请妥善保存 JSON 文件。", false, "migrationMessage");
    } catch (error) {
      message(error.message || "导出失败", true, "migrationMessage");
    }
  });

  $("importSettings").addEventListener("click", () => $("importFile").click());

  $("importFile").addEventListener("change", async event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error("备份文件超过 1 MB。");
      const imported = globalThis.TZMSettingsMigration.parseImport(
        await file.text(),
        globalThis.TZMDomains
      );
      const count = imported.customRules.length;
      if (!confirm("将导入 " + count + " 条自定义规则，并覆盖当前扩展设置。是否继续？")) return;
      settings = imported;
      await persist();
      $("enabled").checked = settings.enabled;
      $("defaultTimezone").value = settings.defaultTimezone;
    $("chinaTimezone").value = settings.chinaTimezone || "Asia/Shanghai";
    $("defaultSummary").textContent = settings.defaultTimezone;
    $("chinaSummary").textContent = settings.chinaTimezone || "Asia/Shanghai";
      $("chinaDetectionEnabled").checked = settings.chinaDetectionEnabled;
      renderRules();
      message("设置导入成功。当前页面会收到更新；其他页面如未更新请刷新。", false, "migrationMessage");
    } catch (error) {
      message(error.message || "导入失败", true, "migrationMessage");
    }
  });

  for (const zone of globalThis.TZMDomains.VALID_ZONES) {
    const opt = document.createElement("option"); opt.value = zone; $("zoneList").append(opt);
  }
  $("timezoneInput").value = "America/Los_Angeles";
  load().catch(error => message(error.message || "读取设置失败", true));
})();
