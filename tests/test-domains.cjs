const assert = require('node:assert/strict');
require('../shared/china-domains.js');
const domains = require('../shared/domain-rules.js');
const defaults = require('../shared/defaults.js');

assert.ok(globalThis.TZM_CHINA_DOMAIN_COUNT >= 50000);
assert.equal(defaults.defaultTimezone, 'America/Los_Angeles');
assert.equal(defaults.chinaDetectionEnabled, true);

const resolve = (host, settings = defaults) => domains.resolve(host, settings);

// Four validated website rules retained from v1.1.1 testing.
assert.equal(resolve('sellercentral.amazon.com').timezone, 'America/Los_Angeles');
assert.equal(resolve('advertising.amazon.com').timezone, 'America/Los_Angeles');
assert.equal(resolve('www.google.com').timezone, 'America/Los_Angeles');
assert.equal(resolve('www.baidu.com').timezone, 'Asia/Shanghai');
assert.equal(resolve('chat.deepseek.com').timezone, 'Asia/Shanghai');

// Explicit Google country-domain exceptions must beat automatic .cn matching.
assert.equal(resolve('google.cn').timezone, 'America/Los_Angeles');
assert.equal(resolve('www.google.com.hk').timezone, 'America/Los_Angeles');

// China suffix and IDN suffix matching.
assert.equal(resolve('shop.example.cn').timezone, 'Asia/Shanghai');
assert.equal(resolve('example.xn--fiqs8s').timezone, 'Asia/Shanghai');
assert.equal(resolve('sub.example.xn--zfr164b').timezone, 'Asia/Shanghai');

// Offline GeoSite CN root-domain matching, including subdomains.
assert.equal(resolve('www.taobao.com').timezone, 'Asia/Shanghai');
assert.equal(resolve('mail.qq.com').timezone, 'Asia/Shanghai');
assert.equal(resolve('www.0000wb.com').category, 'china');

// Unknown domains use the user's selected Los Angeles default.
assert.equal(resolve('unknown-example-987654.invalid').timezone, 'America/Los_Angeles');
assert.equal(resolve('unknown-example-987654.com').timezone, 'America/Los_Angeles');
assert.equal(resolve('www.youtube.com').timezone, 'America/Los_Angeles');
assert.equal(resolve('www.wikipedia.org').timezone, 'America/Los_Angeles');

// User rules have the highest priority and can override built-ins / auto China detection.
const custom = {
  enabled: true,
  defaultTimezone: 'America/Los_Angeles',
  chinaDetectionEnabled: true,
  customRules: [
    { domain: 'special.amazon.com', match: 'suffix', timezone: 'Asia/Shanghai' },
    { domain: 'custom-foreign.example', match: 'exact', timezone: 'America/Los_Angeles' }
  ]
};
assert.equal(resolve('sellercentral.special.amazon.com', custom).timezone, 'Asia/Shanghai');
assert.equal(resolve('custom-foreign.example', custom).timezone, 'America/Los_Angeles');
assert.equal(resolve('sub.custom-foreign.example', custom).timezone, 'America/Los_Angeles');

// Disabling automatic China detection falls through to the configured default.
const disabledChina = { ...defaults, defaultTimezone: 'America/Los_Angeles', chinaDetectionEnabled: false };
assert.equal(resolve('unknown-example-987654.cn', disabledChina).timezone, 'America/Los_Angeles');
assert.equal(resolve('www.taobao.com', disabledChina).timezone, 'America/Los_Angeles');

// Custom normalization and suffix boundaries.
assert.equal(domains.normalizeHost('HTTPS://Example.COM/path?q=1'), 'example.com');
assert.equal(domains.suffixMatch('notamazon.com', 'amazon.com'), false);
assert.equal(domains.suffixMatch('sellercentral.amazon.com', 'amazon.com'), true);
console.log('PASS: independent domain routing, offline China database, overrides, and default-zone tests');

assert.equal(resolve('example.invalid', {...defaults,defaultTimezone:'Europe/London'}).timezone,'Europe/London');
assert.equal(resolve('example.cn', {...defaults,chinaTimezone:'Asia/Tokyo'}).timezone,'Asia/Tokyo');
assert.equal(resolve('www.taobao.com', {...defaults,chinaTimezone:'Asia/Tokyo'}).timezone,'Asia/Tokyo');
assert.equal(resolve('google.cn', {...defaults,chinaTimezone:'Asia/Tokyo'}).timezone,'America/Los_Angeles');
assert.equal(resolve('example.cn', {...defaults,customRules:[{domain:'example.cn',match:'suffix',timezone:'Asia/Kathmandu'}]}).timezone,'Asia/Kathmandu');
assert.equal(domains.validZone('Invalid/Zone'),false);

for (const zone of ['Asia/Tokyo','Europe/London','America/New_York','Asia/Singapore','Asia/Katmandu','Asia/Kathmandu','Australia/Sydney','UTC']) {
  assert.equal(domains.validZone(zone), true, 'valid IANA zone: ' + zone);
  assert.ok(domains.VALID_ZONES.includes(zone), 'zone is discoverable in picker: ' + zone);
}
assert.equal(resolve('unknown-example-987654.invalid',{...defaults,defaultTimezone:'Europe/London'}).timezone,'Europe/London');
assert.equal(resolve('www.taobao.com',{...defaults,chinaTimezone:'Asia/Tokyo'}).timezone,'Asia/Tokyo');
assert.equal(resolve('custom.example',{...defaults,customRules:[{domain:'custom.example',match:'exact',timezone:'Asia/Kathmandu'}]}).timezone,'Asia/Kathmandu');
console.log('PASS: full IANA time-zone support including picker catalog and custom rules');


// Native compatibility exclusions take precedence without altering stored rules.
const nativeSettings = {
  ...defaults,
  defaultTimezone: 'Europe/London',
  chinaTimezone: 'Asia/Tokyo',
  customRules: [
    {domain:'cloudflare.com',match:'suffix',timezone:'Asia/Shanghai'},
    {domain:'challenges.cloudflare.com',match:'exact',timezone:'America/Los_Angeles'}
  ]
};
for (const host of ['cloudflare.com','www.cloudflare.com','dash.cloudflare.com',
  'challenges.cloudflare.com','api.cloudflare.com','deep.sub.cloudflare.com',
  'CLOUDFLARE.COM.','https://dash.cloudflare.com/login']) {
  assert.equal(domains.isNativeHost(host), true, host);
  const result = resolve(host, nativeSettings);
  assert.equal(result.category, 'native', host);
  assert.equal(result.timezone, null, host);
}
for (const host of ['notcloudflare.com','cloudflare.com.example.org','cloudflare-example.com']) {
  assert.equal(domains.isNativeHost(host), false, host);
  assert.notEqual(resolve(host, nativeSettings).timezone, null, host);
}
assert.equal(resolve('advertising.amazon.com', nativeSettings).timezone,'America/Los_Angeles');
assert.equal(resolve('www.google.com', nativeSettings).timezone,'America/Los_Angeles');
assert.equal(resolve('www.taobao.com', nativeSettings).timezone,'Asia/Tokyo');
assert.equal(resolve('unknown-example-987654.invalid', nativeSettings).timezone,'Europe/London');

// Execute the real MAIN entry point in separate JS realms, representing
// the parent page and its cross-origin verification frame. This exercises
// the runtime guard even if the browser were to inject the scripts.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const rootDir = path.resolve(__dirname,'..');
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir,'manifest.json'),'utf8'));
const script = name => fs.readFileSync(path.join(rootDir,name),'utf8');
for (const entry of manifest.content_scripts) {
  assert.deepEqual(entry.exclude_matches, ['*://*.cloudflare.com/*']);
  assert.equal(entry.all_frames, true);
  assert.equal(entry.run_at, 'document_start');
}
function makeFrame(host, protocol = 'https:') {
  const realm = vm.createContext({URL, location:{hostname: host, protocol}});
  vm.runInContext(`
    globalThis.window = globalThis;
    globalThis.listeners = [];
    globalThis.addEventListener = (type, listener) => listeners.push(listener);
    globalThis.originalDate = Date;
    globalThis.originalIntl = Intl.DateTimeFormat;
    globalThis.originalDateNow = Date.now;
    globalThis.originalOffset = Date.prototype.getTimezoneOffset;
    globalThis.originalString = Date.prototype.toString;
    globalThis.originalZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  `,realm);
  for (const name of manifest.content_scripts[0].js) vm.runInContext(script(name),realm,{filename:name});
  return realm;
}
const evaluate = (frame, code) => vm.runInContext(code,frame);
function assertNative(frame) {
  assert.equal(evaluate(frame, 'Date === originalDate && Intl.DateTimeFormat === originalIntl && Date.now === originalDateNow && Date.prototype.getTimezoneOffset === originalOffset && Date.prototype.toString === originalString'),true);
  assert.equal(evaluate(frame, 'Intl.DateTimeFormat().resolvedOptions().timeZone === originalZone'),true);
  assert.equal(evaluate(frame, 'typeof __TZM_MAIN_INSTALLED__'), 'undefined');
  assert.equal(evaluate(frame, 'listeners.length'),0);
}
const parent = makeFrame('advertising.amazon.com');
assert.equal(evaluate(parent,'Intl.DateTimeFormat().resolvedOptions().timeZone'),'America/Los_Angeles');
assert.equal(evaluate(parent,'Date === originalDate'),false);
for (const hostname of ['cloudflare.com','dash.cloudflare.com','challenges.cloudflare.com','cloudflare.com.']) {
  const frame = makeFrame(hostname);
  assertNative(frame);
  frame.testConfig = nativeSettings;
  evaluate(frame, 'for (const fn of listeners) fn({source:window,data:{__tzm_channel:"timezone-manager-lite-v2",config:testConfig}})');
  assertNative(frame);
}
assertNative(makeFrame('', 'about:'));
assert.equal(evaluate(makeFrame('www.baidu.com'),'Intl.DateTimeFormat().resolvedOptions().timeZone'),'Asia/Shanghai');
assert.equal(evaluate(makeFrame('notcloudflare.com'),'Intl.DateTimeFormat().resolvedOptions().timeZone'),'America/Los_Angeles');
console.log('PASS: Native compatibility priority, domain boundaries, manifest exclusions and independent MAIN frame runtime guards');
