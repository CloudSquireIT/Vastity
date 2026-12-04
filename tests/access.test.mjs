// Prova del contatore di accesso (5 minuti al giorno, annuncio = 30 minuti, piani).
// Uso: node tests/access.test.mjs
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { AccessClock, FREE_MS, PASS_MS, dayKey } = await server.ssrLoadModule('/src/core/access.ts');
await server.close();

const day1 = new Date(2026, 11, 4, 10, 0).getTime();
const min = 60e3;
let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log('ok', name); };

t('a fresh day starts fully unlocked with 5 minutes', () => {
  const c = new AccessClock(null, day1);
  assert.equal(c.full, true);
  assert.equal(c.remainingMs, FREE_MS);
  assert.equal(FREE_MS, 5 * min);
  assert.equal(PASS_MS, 30 * min);
});

t('5 minutes of use end full access exactly once', () => {
  const c = new AccessClock(null, day1);
  let ended = 0;
  for (let i = 0; i < 5 * 60 + 10; i++) if (c.tick(1000, day1 + i * 1000)) ended++;
  assert.equal(ended, 1);
  assert.equal(c.full, false);
  assert.equal(c.remainingMs, 0);
});

t('one tick cannot add more than one second (stalled frame)', () => {
  const c = new AccessClock(null, day1);
  c.tick(10 * min, day1);
  assert.equal(c.s.usedMs, 1000);
});

t('an ad gives 30 minutes, then access ends again', () => {
  const c = new AccessClock({ day: dayKey(day1), usedMs: FREE_MS }, day1);
  assert.equal(c.full, false);
  c.grantPass();
  assert.equal(c.full, true);
  assert.equal(c.onPass, true);
  let ended = false;
  for (let i = 0; i < 30 * 60; i++) ended = c.tick(1000, day1 + i * 1000) || ended;
  assert.equal(ended, true);
  assert.equal(c.full, false);
});

t('a new day gives 5 new minutes', () => {
  const c = new AccessClock({ day: dayKey(day1), usedMs: FREE_MS, lastWall: day1 }, day1);
  assert.equal(c.full, false);
  const day2 = day1 + 24 * 3600e3;
  c.tick(0, day2);
  assert.equal(c.full, true);
  assert.equal(c.s.day, dayKey(day2));
});

t('moving the clock backwards does not reset the day', () => {
  const day2 = day1 + 24 * 3600e3;
  const c = new AccessClock({ day: dayKey(day2), usedMs: FREE_MS, lastWall: day2 }, day1);
  assert.equal(c.full, false);
  assert.equal(c.s.day, dayKey(day2));
});

t('Plus and Pro never count and stay unlocked', () => {
  for (const plan of ['plus', 'pro']) {
    const c = new AccessClock({ day: dayKey(day1), usedMs: FREE_MS, plan }, day1);
    assert.equal(c.full, true);
    assert.equal(c.tick(1000, day1), false);
    assert.equal(c.remainingMs, Infinity);
  }
});

t('Plus allows the "limits off" features, Pro also the tools', () => {
  const plus = new AccessClock({ plan: 'plus' }, day1);
  const pro = new AccessClock({ plan: 'pro' }, day1);
  const free = new AccessClock(null, day1);
  for (const f of ['ultra', 'deepSpace', 'allExo', 'tours', 'cleanShare']) { assert.equal(plus.planAllows(f), true, f); assert.equal(pro.planAllows(f), true, f); }
  for (const f of ['journal', 'astrophoto', 'cloud', 'widgets']) { assert.equal(plus.planAllows(f), false, f); assert.equal(pro.planAllows(f), true, f); }
  assert.equal(free.planAllows('ultra'), false);
});

t('corrupt saved data falls back safely', () => {
  const c = new AccessClock({ plan: 'gold', usedMs: -5, passMs: 9e12 }, day1);
  assert.equal(c.plan, 'free');
  assert.equal(c.s.usedMs, 0);
  assert.equal(c.s.passMs, PASS_MS);
});

console.log(`\n${ok} tests passed`);
