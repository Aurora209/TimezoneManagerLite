const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
assert.equal(manifest.version, JSON.parse(fs.readFileSync(path.join(root, 'reports/source-info.json'), 'utf8')).version);
assert.deepEqual(manifest.permissions, ['storage', 'activeTab']);
assert.equal(Object.hasOwn(manifest, 'host_permissions'), false);
assert.equal(Object.hasOwn(manifest, 'background'), false);
assert.equal(manifest.content_scripts.length, 2);
for (const entry of manifest.content_scripts) {
  assert.deepEqual(entry.matches, ['http://*/*', 'https://*/*']);
  assert.equal(entry.run_at, 'document_start');
  assert.equal(entry.all_frames, true);
}
const files = [
  'bridge.js', 'main.js', 'popup/popup.js', 'options/options.js', 'shared/settings-migration.js',
  'shared/defaults.js', 'shared/domain-rules.js', 'shared/timezone-core.js', 'shared/settings-migration.js',
  'shared/china-domains.js'
];
const code = files.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
for (const pattern of [
  /\bfetch\s*\(/i,
  /XMLHttpRequest/i,
  /\bWebSocket\b/i,
  /\bEventSource\b/i,
  /sendBeacon/i,
  /chrome\.debugger/i,
  /chrome\.cookies/i,
  /chrome\.history/i,
  /chrome\.webRequest/i,
  /chrome\.scripting/i,
  /remote-debugging-port/i,
  /<script[^>]+src=["']https?:/i,
  /clash-rules/i,
  /resolveClash/i,
  /mihomo/i,
  /\bclash\b/i
]) assert.equal(pattern.test(code), false, `Unexpected network/debugger/proxy dependency: ${pattern}`);
assert.equal(code.includes('chrome.storage.local'), true);
assert.equal(manifest.content_scripts[0].world, 'MAIN');
assert.equal(manifest.icons['128'], 'icons/icon128.png');
assert.equal(manifest.default_locale, undefined);
assert.equal(manifest.content_scripts[1].world, 'ISOLATED');
const optionsHtml = fs.readFileSync(path.join(root, 'options/options.html'), 'utf8');
const popupHtml = fs.readFileSync(path.join(root, 'popup/popup.html'), 'utf8');
assert.equal(/Clash|Mihomo/i.test(optionsHtml + popupHtml), false);
assert.equal(/zoneList|<datalist/i.test(optionsHtml), false);
assert.equal((optionsHtml.match(/data-timezone-picker/g) || []).length, 3);
assert.equal(/Clash|Mihomo/i.test(fs.readFileSync(path.join(root, 'options/options.html'), 'utf8')), false);
assert.equal(/zoneList|<datalist/i.test(fs.readFileSync(path.join(root, 'options/options.html'), 'utf8')), false);
console.log('PASS: static manifest, no-Clash-dependency, and security source checks');
