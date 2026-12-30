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
      if (!globalThis.TZMDomains.validZone($("defaultTimezone").value.trim()) || !globalThis.TZMDomains.validZone($("chinaTimezone").value.trim())) throw new Error("请输入有效的 IANA 时区。");
      settings.defaultTimezone = $("defaultTimezone").value.trim();
      settings.chinaTimezone = $("chinaTimezone").value.trim();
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
        timezone: $("timezoneInput").value.trim()
      });
      if (!rule) throw new Error("规则无效，请检查域名和时区。");
      settings.customRules = settings.customRules.filter(item => !(item.domain === rule.domain && item.match === rule.match));
      settings.customRules.push(rule);
      await persist();
      $("domainInput").value = "";
      renderRules();
      message("规则已添加。原生兼容排除优先；其他自定义规则优先于内置规则和中国域名数据库。", false, "ruleMessage");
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

  const ALL_ZONES = Array.from(new Set(globalThis.TZMDomains.VALID_ZONES)).sort((a,b)=>a.localeCompare(b));
  const COMMON_ZONES = ["UTC","Asia/Shanghai","America/Los_Angeles","America/New_York","America/Chicago","America/Denver","America/Anchorage","Pacific/Honolulu","Europe/London","Europe/Paris","Europe/Berlin","Asia/Tokyo","Asia/Seoul","Asia/Singapore","Asia/Dubai","Asia/Kolkata","Asia/Kathmandu","Australia/Sydney","Australia/Adelaide","Pacific/Auckland"];
  const ZONE_LABELS = {"UTC":"协调世界时","Asia/Shanghai":"中国 · 上海 / 北京","America/Los_Angeles":"美国 · 洛杉矶 / 太平洋时间","America/New_York":"美国 · 纽约 / 东部时间","America/Chicago":"美国 · 芝加哥 / 中部时间","America/Denver":"美国 · 丹佛 / 山地时间","America/Anchorage":"美国 · 安克雷奇","Pacific/Honolulu":"美国 · 檀香山","Europe/London":"英国 · 伦敦","Europe/Paris":"法国 · 巴黎","Europe/Berlin":"德国 · 柏林","Asia/Tokyo":"日本 · 东京","Asia/Seoul":"韩国 · 首尔","Asia/Singapore":"新加坡","Asia/Dubai":"阿联酋 · 迪拜","Asia/Kolkata":"印度 · 加尔各答","Asia/Kathmandu":"尼泊尔 · 加德满都","Australia/Sydney":"澳大利亚 · 悉尼","Australia/Adelaide":"澳大利亚 · 阿德莱德","Pacific/Auckland":"新西兰 · 奥克兰"};

  function initTimezonePicker(inputId) {
    const input=$(inputId), wrapper=input.closest(".timezone-picker"), menu=wrapper.querySelector(".timezone-menu"), toggle=wrapper.querySelector(".timezone-toggle");
    let showAll=false, activeIndex=-1;
    function close(){menu.hidden=true;input.setAttribute("aria-expanded","false");toggle.setAttribute("aria-expanded","false");activeIndex=-1;}
    function selectZone(zone){input.value=zone;input.dispatchEvent(new Event("change",{bubbles:true}));input.focus({preventScroll:true});close();}
    function render(){
      menu.replaceChildren();
      const query=input.dataset.searchActive==="true"?input.value.trim().toLocaleLowerCase():"";
      const source=query||showAll?ALL_ZONES:COMMON_ZONES.filter(zone=>ALL_ZONES.includes(zone));
      const visible=query?source.filter(zone=>(zone+" "+(ZONE_LABELS[zone]||"")+" "+zone.split("/").pop().replace(/_/g," ")).toLocaleLowerCase().includes(query)):source;
      const hint=document.createElement("div");hint.className="timezone-menu-hint";hint.textContent=query?"搜索浏览器支持的 IANA 时区；也可直接输入完整时区名称。":showAll?"全部可选时区（按名称排序）":"常用时区 · 点击选择；也可输入城市名或 IANA 名称搜索全部时区。";menu.append(hint);
      visible.forEach(zone=>{
        const option=document.createElement("button");option.type="button";option.className="timezone-option";option.setAttribute("role","option");option.setAttribute("aria-selected",String(zone===input.value));
        const name=document.createElement("span");name.className="timezone-option-name";name.textContent=zone;
        const label=document.createElement("span");label.className="timezone-option-label";label.textContent=ZONE_LABELS[zone]||zone.split("/").pop().replace(/_/g," ");
        option.append(name,label);option.addEventListener("click",()=>selectZone(zone));option.addEventListener("mouseenter",()=>{activeIndex=Array.from(menu.querySelectorAll(".timezone-option")).indexOf(option);});menu.append(option);
      });
      if(!visible.length){const empty=document.createElement("div");empty.className="timezone-menu-empty";empty.textContent="没有找到匹配项。你仍可直接输入有效的 IANA 时区，例如 Asia/Tokyo。";menu.append(empty);}
      if(!query&&!showAll){const all=document.createElement("button");all.type="button";all.className="timezone-show-all";all.textContent="浏览全部 "+ALL_ZONES.length.toLocaleString("zh-CN")+" 个时区";all.addEventListener("click",()=>{showAll=true;activeIndex=-1;render();menu.scrollTop=0;});menu.append(all);}
      menu.hidden=false;input.setAttribute("aria-expanded","true");toggle.setAttribute("aria-expanded","true");
    }
    input.addEventListener("focus",()=>{input.dataset.searchActive="false";showAll=false;activeIndex=-1;render();});
    input.addEventListener("input",()=>{input.dataset.searchActive="true";showAll=true;activeIndex=-1;render();});
    toggle.addEventListener("click",()=>{if(menu.hidden){input.dataset.searchActive="false";showAll=false;activeIndex=-1;render();input.focus();}else close();});
    input.addEventListener("keydown",event=>{
      if(event.key==="Escape"){close();return;}
      if(event.key==="ArrowDown"){event.preventDefault();if(menu.hidden){input.dataset.searchActive="false";activeIndex=-1;render();}const opts=Array.from(menu.querySelectorAll(".timezone-option"));if(opts.length){activeIndex=Math.min(activeIndex+1,opts.length-1);opts[activeIndex].focus();}}
    });
    menu.addEventListener("keydown",event=>{
      const opts=Array.from(menu.querySelectorAll(".timezone-option"));
      if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();const d=event.key==="ArrowDown"?1:-1;activeIndex=Math.max(0,Math.min(activeIndex+d,opts.length-1));opts[activeIndex]?.focus();}
      else if(event.key==="Enter"&&activeIndex>=0){event.preventDefault();opts[activeIndex]?.click();}
      else if(event.key==="Escape"){close();input.focus();}
    });
    wrapper.addEventListener("keydown",event=>{if(event.key==="Escape")close();});
    document.addEventListener("pointerdown",event=>{if(!wrapper.contains(event.target))close();});
  }
  ["defaultTimezone","chinaTimezone","timezoneInput"].forEach(initTimezonePicker);
  $("timezoneInput").value="America/Los_Angeles";
  load().catch(error=>message(error.message||"读取设置失败",true));
})();
