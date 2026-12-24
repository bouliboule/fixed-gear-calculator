// The page in a real browser. The expected numbers come from calc.js, which calc.test.js checks.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { analyse } from '../js/calc.js';
import { DEFAULT_TIRE, TIRES } from '../js/tires.js';

let site;
before(async () => { site = await open({ root: new URL('../', import.meta.url) }); });
after(() => site?.close());

const phone = (path = '/') => site.page({ path, width: 390, height: 844, touch: true });
const results = (ring, sprocket, circumferenceMm = TIRES.get(DEFAULT_TIRE).mm, ambidextrous = false) => analyse({ ring, sprocket, circumferenceMm, ambidextrous });
const shown = (page) => page.run(() => Object.fromEntries(['v-ratio', 'v-patches', 'v-dev'].map((id) => [id, document.getElementById(id).innerText.replace(/\s+/g, ' ').trim()])));

test('the steppers change the gear and every result', async () => {
  const page = await phone('/#46x18&t=' + encodeURIComponent(DEFAULT_TIRE) + '&u=m&l=en');
  let r = results(46, 18);
  assert.deepEqual(await shown(page), { 'v-ratio': r.ratio.toFixed(2), 'v-patches': String(r.patches), 'v-dev': `${r.developmentM.toFixed(2)} m` });
  await page.click('[data-for=ring] [data-step="1"]');
  await page.click('[data-for=sprocket] [data-step="-1"]');
  r = results(47, 17);
  assert.deepEqual(await shown(page), { 'v-ratio': r.ratio.toFixed(2), 'v-patches': String(r.patches), 'v-dev': `${r.developmentM.toFixed(2)} m` });
  assert.match(await page.run(() => location.hash), /^#47x17&/);
  assert.equal(await page.run(() => document.querySelectorAll('#speeds > div').length), r.speeds.length);
  assert.equal(await page.run(() => document.querySelectorAll('#equivalents button').length), r.equivalents.length);
  assert.ok(await page.run(() => document.querySelectorAll('#wheel *').length > 10), 'the wheel is drawn');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a typed gear out of range comes back in range', async () => {
  const page = await phone();
  await page.type('#ring', '999');
  assert.equal(await page.run(() => document.getElementById('ring').value), '70');
  await page.type('#sprocket', '1');
  assert.equal(await page.run(() => document.getElementById('sprocket').value), '9');
  await page.close();
});

test('a tyre of your own, in ETRTO', async () => {
  const page = await phone();
  assert.equal(await page.run(() => document.getElementById('custom-row').hidden), true);
  await page.choose('#tire', 'custom');
  await page.type('#custom', '25-622');
  assert.match(await page.text('#custom-hint'), /25-622 ≈ \d{4} mm/);
  const mm = +/c=(\d+)/.exec(await page.run(() => location.hash))[1];
  assert.equal((await shown(page))['v-dev'], `${results(46, 18, mm).developmentM.toFixed(2)} m`);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('language and units change the page and are kept', async () => {
  const page = await phone(), title = await page.text('h1');
  await page.click('label[for=l-fr]');
  await page.click('label[for=u-i]');
  assert.notEqual(await page.text('h1'), title);
  assert.equal(await page.run(() => document.documentElement.lang), 'fr');
  assert.match(await page.text('#speeds'), /mph/);
  assert.match(await page.text('#v-ratio'), /^\d,\d\d$/, 'a comma in French');
  await page.go('/?again');
  assert.equal(await page.run(() => document.documentElement.lang), 'fr');
  assert.match(await page.text('#speeds'), /mph/);
  assert.equal(await page.run(() => [...document.querySelectorAll('[data-i18n], [data-i18n-html]')].some((e) => /undefined/.test(e.textContent))), false);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the skid switch, the explanations and an equivalent gear', async () => {
  const page = await phone('/#47x17&u=m&l=en'), r = results(47, 17, undefined, true);
  await page.click('#ambi');
  assert.equal((await shown(page))['v-patches'], `${r.patchesSingle} / ${r.patches}`);
  for (const help of ['ratio', 'patches', 'development']) {
    await page.click(`[data-help=${help}]`);
    assert.ok((await page.text('#dialog-body')).length > 20, help);
    await page.click('#dialog button');
  }
  const gear = await page.run(() => { const b = document.querySelector('#equivalents button:not([aria-current])'); return `${b.dataset.ring}x${b.dataset.sprocket}`; });
  await page.click('#equivalents button:not([aria-current])');
  assert.ok((await page.run(() => location.hash)).startsWith(`#${gear}&`));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('nothing sticks out on a phone', async () => {
  for (const width of [320, 390]) {
    const page = await site.page({ width, height: 800, touch: true });
    for (const lang of ['en', 'fr']) { await page.click(`label[for=l-${lang}]`); assert.deepEqual(await page.tooWide(), [], `${width} px, ${lang}`); }
    await page.close();
  }
});
