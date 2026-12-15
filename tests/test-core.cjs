'use strict';
const assert = require('node:assert/strict');
const core = require('../shared/timezone-core.js');
const NativeDate = global.Date;
const NativeDateTimeFormat = Intl.DateTimeFormat;

try {
  core.apply('America/Los_Angeles');
  assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, 'America/Los_Angeles');
  // Regression: page libraries may monkey-patch Date static methods. The wrapper
  // must preserve writable descriptors rather than throwing in strict mode.
  for (const key of ['now', 'UTC', 'parse']) {
    assert.equal(Object.getOwnPropertyDescriptor(Date, key).writable, true, `Date.${key} must remain writable`);
  }
  const savedNow = Date.now;
  Date.now = function patchedNow() { return 123; };
  assert.equal(Date.now(), 123);
  Date.now = savedNow;
  const savedParse = Date.parse;
  Date.parse = function patchedParse() { return 456; };
  assert.equal(Date.parse('anything'), 456);
  Date.parse = savedParse;
  const savedUTC = Date.UTC;
  Date.UTC = function patchedUTC() { return 789; };
  assert.equal(Date.UTC(2026, 0, 1), 789);
  Date.UTC = savedUTC;
  const winter = new Date('2026-12-15T12:00:00Z');
  assert.equal(winter.getHours(), 4);
  assert.equal(winter.getTimezoneOffset(), 480);
  assert.match(winter.toString(), /GMT-0800/);
  assert.equal(winter.toISOString(), '2026-12-15T12:00:00.000Z');
  const constructed = new Date(2026, 11, 15, 4, 0, 0);
  assert.equal(constructed.toISOString(), '2026-12-15T12:00:00.000Z');
  assert.equal(new Date('2026-12-15T04:00:00').toISOString(), '2026-12-15T12:00:00.000Z');
  const explicit = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', hour: '2-digit', hourCycle: 'h23' });
  assert.equal(explicit.resolvedOptions().timeZone, 'Asia/Shanghai');
  assert.equal(new Intl.DateTimeFormat('en-US', { timeZone: undefined }).resolvedOptions().timeZone, 'America/Los_Angeles');
  const summer = new Date('2026-07-15T12:00:00Z');
  assert.equal(summer.getHours(), 5);
  assert.equal(summer.getTimezoneOffset(), 420);
  const springGap = new Date(2026, 2, 8, 2, 30, 0);
  assert.equal(springGap.toISOString(), '2026-03-08T10:30:00.000Z');
  const fallOverlap = new Date(2026, 10, 1, 1, 30, 0);
  assert.equal(fallOverlap.toISOString(), '2026-11-01T08:30:00.000Z');
  const setter = new Date('2026-12-15T12:00:00Z');
  setter.setHours(5);
  assert.equal(setter.toISOString(), '2026-12-15T13:00:00.000Z');

  core.apply('Asia/Shanghai');
  assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, 'Asia/Shanghai');
  const china = new Date('2026-12-15T12:00:00Z');
  assert.equal(china.getHours(), 20);
  assert.equal(china.getTimezoneOffset(), -480);
  assert.equal(new Intl.DateTimeFormat('en-US', { hour: '2-digit', hourCycle: 'h23' }).format(china), '20');
  for (const [zone,winter,summer] of [['Asia/Tokyo',-540,-540],['Europe/London',0,-60],['America/New_York',300,240],['Asia/Kathmandu',-345,-345],['Australia/Adelaide',-630,-570],['UTC',0,0]]) {
    assert.equal(core.apply(zone).applied,true);
    assert.ok(new Date('2026-12-15T12:00:00Z').getTimezoneOffset() === winter);
    assert.ok(new Date('2026-07-15T12:00:00Z').getTimezoneOffset() === summer);
    assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone,new NativeDateTimeFormat('en-US',{timeZone:zone}).resolvedOptions().timeZone);
  }
  assert.equal(core.apply('Invalid/Zone').applied,false);
  core.restore();
  assert.equal(global.Date, NativeDate);
  assert.equal(Intl.DateTimeFormat, NativeDateTimeFormat);
  console.log('PASS: Date / Intl timezone simulation tests');
} finally {
  core.restore();
}
