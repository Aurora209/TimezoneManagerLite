(function (root) {
  "use strict";

  const NativeDate = root.Date;
  const NativeIntl = root.Intl;
  const NativeDateTimeFormat = NativeIntl.DateTimeFormat;
  const originalDateDescriptors = new Map();
  const originalIntlDescriptor = Object.getOwnPropertyDescriptor(NativeIntl, "DateTimeFormat");
  const originalIntlPrototypeConstructorDescriptor = Object.getOwnPropertyDescriptor(NativeDateTimeFormat.prototype, "constructor");
  let activeZone = null;
  let installed = false;

  const localGetterNames = [
    "getFullYear", "getMonth", "getDate", "getDay", "getHours",
    "getMinutes", "getSeconds", "getMilliseconds", "getYear",
    "getTimezoneOffset"
  ];
  const localSetterMap = {
    setFullYear: "setUTCFullYear",
    setMonth: "setUTCMonth",
    setDate: "setUTCDate",
    setHours: "setUTCHours",
    setMinutes: "setUTCMinutes",
    setSeconds: "setUTCSeconds",
    setMilliseconds: "setUTCMilliseconds"
  };
  const localeMethodNames = ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"];
  const stringMethodNames = ["toString", "toDateString", "toTimeString"];

  function pad(value, length) {
    return String(Math.abs(value)).padStart(length, "0");
  }

  function utcWallEpoch(parts) {
    const d = new NativeDate(0);
    d.setUTCFullYear(parts.year, parts.month - 1, parts.day);
    d.setUTCHours(parts.hour || 0, parts.minute || 0, parts.second || 0, parts.millisecond || 0);
    return d.getTime();
  }

  function formatter(zone, options) {
    return new NativeDateTimeFormat("en-US-u-ca-gregory-nu-latn", Object.assign({
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }, options || {}));
  }

  function partsAt(epoch, zone) {
    const d = new NativeDate(epoch);
    if (!Number.isFinite(d.getTime())) return null;
    const parts = formatter(zone).formatToParts(d);
    const out = {};
    for (const part of parts) {
      if (part.type !== "literal") out[part.type] = Number(part.value);
    }
    out.year = out.year;
    out.month = out.month;
    out.day = out.day;
    out.hour = out.hour === 24 ? 0 : out.hour;
    out.minute = out.minute;
    out.second = out.second;
    out.millisecond = d.getUTCMilliseconds();
    out.weekday = new NativeDate(utcWallEpoch(out)).getUTCDay();
    return out;
  }

  function offsetMinutesAt(epoch, zone) {
    const p = partsAt(epoch, zone);
    if (!p) return NaN;
    const wall = utcWallEpoch(p) - p.millisecond;
    const wholeSecond = Math.floor(epoch / 1000) * 1000;
    return (wall - wholeSecond) / 60000;
  }

  function sameWall(a, b) {
    return a.year === b.year && a.month === b.month && a.day === b.day &&
      a.hour === b.hour && a.minute === b.minute && a.second === b.second &&
      a.millisecond === b.millisecond;
  }

  function epochFromWall(parts, zone) {
    const normalized = {
      year: parts.year, month: parts.month, day: parts.day,
      hour: parts.hour || 0, minute: parts.minute || 0,
      second: parts.second || 0, millisecond: parts.millisecond || 0
    };
    const naive = utcWallEpoch(normalized);
    const offsets = new Set();
    for (const delta of [-36, -12, 0, 12, 36]) {
      const offset = offsetMinutesAt(naive + delta * 3600000, zone);
      if (Number.isFinite(offset)) offsets.add(offset * 60000);
    }
    const candidates = Array.from(offsets, offset => naive - offset);
    const exact = candidates.filter(candidate => sameWall(partsAt(candidate, zone), normalized));
    if (exact.length) return Math.min(...exact); // Earlier occurrence for a fall-back overlap.

    // A wall time inside a DST gap does not exist. Match the browser-like
    // normalization to the first resulting wall time after the requested one.
    let bestAfter = null;
    let bestAfterDelta = Infinity;
    let bestAny = null;
    let bestAnyDelta = Infinity;
    for (const candidate of candidates) {
      const p = partsAt(candidate, zone);
      if (!p) continue;
      const wallDelta = utcWallEpoch(p) - naive;
      if (wallDelta >= 0 && wallDelta < bestAfterDelta) {
        bestAfter = candidate;
        bestAfterDelta = wallDelta;
      }
      if (Math.abs(wallDelta) < bestAnyDelta) {
        bestAny = candidate;
        bestAnyDelta = Math.abs(wallDelta);
      }
    }
    return bestAfter !== null ? bestAfter : (bestAny !== null ? bestAny : naive);
  }

  function localParts(date) {
    return partsAt(date.getTime(), activeZone);
  }

  function saveDescriptor(name) {
    if (!originalDateDescriptors.has(name)) {
      originalDateDescriptors.set(name, Object.getOwnPropertyDescriptor(NativeDate.prototype, name));
    }
  }

  function defineDateMethod(name, value) {
    saveDescriptor(name);
    Object.defineProperty(NativeDate.prototype, name, {
      configurable: true,
      writable: true,
      value
    });
  }

  function makePseudoDate(parts) {
    return new NativeDate(utcWallEpoch(parts));
  }

  function setLocalField(methodName, args) {
    const date = this;
    let p = localParts(date);
    if (!p) {
      if (methodName === "setFullYear" || methodName === "setMonth" || methodName === "setDate" ||
          methodName === "setHours" || methodName === "setMinutes" || methodName === "setSeconds" ||
          methodName === "setMilliseconds") {
        p = { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, millisecond: 0 };
      } else {
        return NaN;
      }
    }
    const pseudo = makePseudoDate(p);
    NativeDate.prototype[localSetterMap[methodName]].apply(pseudo, args);
    if (!Number.isFinite(pseudo.getTime())) {
      date.setTime(NaN);
      return NaN;
    }
    const normalized = {
      year: pseudo.getUTCFullYear(), month: pseudo.getUTCMonth() + 1,
      day: pseudo.getUTCDate(), hour: pseudo.getUTCHours(),
      minute: pseudo.getUTCMinutes(), second: pseudo.getUTCSeconds(),
      millisecond: pseudo.getUTCMilliseconds()
    };
    const result = epochFromWall(normalized, activeZone);
    date.setTime(result);
    return result;
  }

  function parseLocalIso(input, zone) {
    const match = /^([+-]?\d{4,6})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/.exec(input);
    if (!match) return null;
    const msText = (match[7] || "0").slice(0, 3).padEnd(3, "0");
    return epochFromWall({
      year: Number(match[1]), month: Number(match[2]), day: Number(match[3]),
      hour: Number(match[4]), minute: Number(match[5]), second: Number(match[6] || 0),
      millisecond: Number(msText)
    }, zone);
  }

  function makeLocalDate(args, zone) {
    if (args.length === 0) return new NativeDate();
    if (args.length === 1) {
      const value = args[0];
      if (typeof value === "string") {
        const parsed = parseLocalIso(value, zone);
        if (parsed !== null) return new NativeDate(parsed);
      }
      return new NativeDate(value);
    }
    const year = Number(args[0]);
    const month = Number(args[1]);
    const day = args.length > 2 ? Number(args[2]) : 1;
    const hour = args.length > 3 ? Number(args[3]) : 0;
    const minute = args.length > 4 ? Number(args[4]) : 0;
    const second = args.length > 5 ? Number(args[5]) : 0;
    const millisecond = args.length > 6 ? Number(args[6]) : 0;
    const pseudo = new NativeDate(0);
    const adjustedYear = year >= 0 && year <= 99 ? year + 1900 : year;
    pseudo.setUTCFullYear(adjustedYear, month, day);
    pseudo.setUTCHours(hour, minute, second, millisecond);
    if (!Number.isFinite(pseudo.getTime())) return new NativeDate(NaN);
    return new NativeDate(epochFromWall({
      year: pseudo.getUTCFullYear(), month: pseudo.getUTCMonth() + 1,
      day: pseudo.getUTCDate(), hour: pseudo.getUTCHours(),
      minute: pseudo.getUTCMinutes(), second: pseudo.getUTCSeconds(),
      millisecond: pseudo.getUTCMilliseconds()
    }, zone));
  }

  function installDateWrapper() {
    const WrappedDate = function (...args) {
      if (!new.target) return new NativeDate().toString();
      const instance = makeLocalDate(args, activeZone);
      if (new.target === WrappedDate) return instance;
      return Reflect.construct(NativeDate, [instance.getTime()], new.target);
    };
    WrappedDate.prototype = NativeDate.prototype;
    saveDescriptor("constructor");
    Object.defineProperty(NativeDate.prototype, "constructor", { configurable: true, writable: true, value: WrappedDate });
    Object.setPrototypeOf(WrappedDate, NativeDate);
    Object.defineProperties(WrappedDate, {
      now: { value: NativeDate.now.bind(NativeDate), writable: true, configurable: true },
      UTC: { value: NativeDate.UTC.bind(NativeDate), writable: true, configurable: true },
      parse: {
        value: function (value) {
          if (typeof value === "string") {
            const parsed = parseLocalIso(value, activeZone);
            if (parsed !== null) return parsed;
          }
          return NativeDate.parse(value);
        }, writable: true, configurable: true
      }
    });
    Object.defineProperty(root, "Date", {
      configurable: true, writable: true, value: WrappedDate
    });
  }

  function installIntlWrapper() {
    function WrappedDateTimeFormat(locales, options) {
      const opts = Object.assign({}, options || {});
      if (opts.timeZone === undefined) opts.timeZone = activeZone;
      return new NativeDateTimeFormat(locales, opts);
    }
    Object.setPrototypeOf(WrappedDateTimeFormat, NativeDateTimeFormat);
    WrappedDateTimeFormat.prototype = NativeDateTimeFormat.prototype;
    Object.defineProperty(NativeDateTimeFormat.prototype, "constructor", {
      configurable: true, writable: true, value: WrappedDateTimeFormat
    });
    Object.defineProperty(NativeIntl, "DateTimeFormat", {
      configurable: true, writable: true, value: WrappedDateTimeFormat
    });
  }

  function installDateMethods() {
    for (const name of localGetterNames) {
      defineDateMethod(name, function () {
        if (name === "getTimezoneOffset") return -offsetMinutesAt(this.getTime(), activeZone);
        const p = localParts(this);
        if (!p) return NaN;
        if (name === "getFullYear") return p.year;
        if (name === "getMonth") return p.month - 1;
        if (name === "getDate") return p.day;
        if (name === "getDay") return p.weekday;
        if (name === "getHours") return p.hour;
        if (name === "getMinutes") return p.minute;
        if (name === "getSeconds") return p.second;
        if (name === "getMilliseconds") return p.millisecond;
        if (name === "getYear") return p.year - 1900;
        return NaN;
      });
    }

    for (const [name] of Object.entries(localSetterMap)) {
      defineDateMethod(name, function (...args) { return setLocalField.call(this, name, args); });
    }
    defineDateMethod("setYear", function (year) {
      const p = localParts(this);
      if (!p && !Number.isFinite(this.getTime())) return setLocalField.call(this, "setFullYear", [year]);
      let y = Number(year);
      if (y >= 0 && y <= 99) y += 1900;
      return setLocalField.call(this, "setFullYear", [y]);
    });

    defineDateMethod("toLocaleString", function (locales, options) {
      const opts = Object.assign({}, options || {});
      if (opts.timeZone === undefined) opts.timeZone = activeZone;
      return new NativeDateTimeFormat(locales, opts).format(this);
    });
    defineDateMethod("toLocaleDateString", function (locales, options) {
      const opts = Object.assign({}, options || {});
      if (opts.dateStyle === undefined && opts.year === undefined && opts.month === undefined && opts.day === undefined) {
        Object.assign(opts, { year: "numeric", month: "numeric", day: "numeric" });
      }
      if (opts.timeZone === undefined) opts.timeZone = activeZone;
      return new NativeDateTimeFormat(locales, opts).format(this);
    });
    defineDateMethod("toLocaleTimeString", function (locales, options) {
      const opts = Object.assign({}, options || {});
      if (opts.timeStyle === undefined && opts.hour === undefined && opts.minute === undefined && opts.second === undefined) {
        Object.assign(opts, { hour: "numeric", minute: "numeric", second: "numeric" });
      }
      if (opts.timeZone === undefined) opts.timeZone = activeZone;
      return new NativeDateTimeFormat(locales, opts).format(this);
    });

    const weekday = formatter(activeZone, { weekday: "short" });
    const month = formatter(activeZone, { month: "short" });
    const zoneNameFormatter = formatter(activeZone, { timeZoneName: "long" });
    defineDateMethod("toDateString", function () {
      if (!Number.isFinite(this.getTime())) return "Invalid Date";
      const p = localParts(this);
      const wd = weekday.formatToParts(this).find(x => x.type === "weekday").value;
      const mo = month.formatToParts(this).find(x => x.type === "month").value;
      return `${wd} ${mo} ${pad(p.day, 2)} ${pad(p.year, 4)}`;
    });
    defineDateMethod("toTimeString", function () {
      if (!Number.isFinite(this.getTime())) return "Invalid Date";
      const p = localParts(this);
      const offset = Math.round(-offsetMinutesAt(this.getTime(), activeZone));
      const sign = offset >= 0 ? "-" : "+";
      const abs = Math.abs(offset);
      const gmt = `GMT${sign}${pad(Math.floor(abs / 60), 2)}${pad(abs % 60, 2)}`;
      const zoneName = zoneNameFormatter.formatToParts(this).find(x => x.type === "timeZoneName");
      return `${pad(p.hour, 2)}:${pad(p.minute, 2)}:${pad(p.second, 2)} ${gmt} (${zoneName ? zoneName.value : activeZone})`;
    });
    defineDateMethod("toString", function () {
      if (!Number.isFinite(this.getTime())) return "Invalid Date";
      return `${this.toDateString()} ${this.toTimeString()}`;
    });
  }

  function restore() {
    if (!installed) return;
    for (const [name, descriptor] of originalDateDescriptors.entries()) {
      if (descriptor) Object.defineProperty(NativeDate.prototype, name, descriptor);
      else delete NativeDate.prototype[name];
    }
    originalDateDescriptors.clear();
    Object.defineProperty(root, "Date", {
      configurable: true, writable: true, value: NativeDate
    });
    if (originalIntlDescriptor) Object.defineProperty(NativeIntl, "DateTimeFormat", originalIntlDescriptor);
    if (originalIntlPrototypeConstructorDescriptor) {
      Object.defineProperty(NativeDateTimeFormat.prototype, "constructor", originalIntlPrototypeConstructorDescriptor);
    }
    activeZone = null;
    installed = false;
  }

  function apply(zone) {
    let valid = false;
    try { if (typeof zone === "string" && /^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)) { new NativeDateTimeFormat("en-US", {timeZone: zone}); valid = true; } } catch (_) {}
    if (!valid) {
      restore();
      return { applied: false, zone: null };
    }
    if (activeZone === zone && installed) return { applied: true, zone };
    restore();
    activeZone = zone;
    installIntlWrapper();
    installDateMethods();
    installDateWrapper();
    installed = true;
    return { applied: true, zone };
  }

  root.TZMCore = { apply, restore, getActiveZone: () => activeZone };
  if (typeof module !== "undefined" && module.exports) module.exports = root.TZMCore;
})(globalThis);
