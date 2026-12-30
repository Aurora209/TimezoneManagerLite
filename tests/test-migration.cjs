const assert = require('node:assert/strict');
const domains = require('../shared/domain-rules.js');
const migration = require('../shared/settings-migration.js');

const source = {
  enabled: true,
  defaultTimezone: 'America/Los_Angeles',
  chinaDetectionEnabled: true,
  customRules: [
    { domain: 'youtube.com', match: 'suffix', timezone: 'America/Los_Angeles' },
    { domain: 'special.example.cn', match: 'exact', timezone: 'America/Los_Angeles' }
  ]
};
const payload = migration.createExport(source, '2.0.1', new Date('2026-12-15T00:00:00Z'), domains);
assert.equal(payload.schema, 'timezone-manager-lite-settings');
assert.equal(payload.schemaVersion, 1);
const restored = migration.parseImport(JSON.stringify(payload), domains);
assert.deepEqual(restored, source);
assert.throws(() => migration.parseImport('{"schema":"wrong"}', domains), /Unsupported backup/);
assert.throws(() => migration.parseImport(JSON.stringify({ ...payload, settings: { ...source, customRules: [{ domain: 'bad domain', match: 'suffix', timezone: 'Asia/Shanghai' }] } }), domains), /invalid custom domain rule/);
assert.throws(() => migration.parseImport('x'.repeat(1024 * 1024 + 1), domains), /larger than 1 MB/);
console.log('PASS: settings export/import schema, validation, and rule preservation');

const multi = {...source, defaultTimezone:'Europe/London',chinaTimezone:'Asia/Tokyo',customRules:[{domain:'example.com',match:'suffix',timezone:'Asia/Kathmandu'}]};
assert.deepEqual(migration.parseImport(JSON.stringify(migration.createExport(multi,'0.0.2',new Date(),domains)),domains),multi);


// A stored Cloudflare rule survives export/import unchanged; the runtime
// compatibility exclusion takes priority without deleting user data.
const nativeBackup = {...source,customRules:[{domain:'cloudflare.com',match:'suffix',timezone:'Asia/Shanghai'}]};
const nativeRestored = migration.parseImport(JSON.stringify(migration.createExport(nativeBackup,'0.0.4',new Date(),domains)),domains);
assert.deepEqual(nativeRestored,nativeBackup);
assert.equal(domains.resolve('dash.cloudflare.com',nativeRestored).category,'native');
console.log('PASS: Native compatibility mode preserves existing stored custom rules');
