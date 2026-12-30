// Rehearsal only, never merged: the same data in the app before and after, in a real browser.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ME, missing, serve } from './server.mjs';
const URLS = { master: 'http://localhost:4001', texts: 'http://localhost:4002', after: 'http://localhost:4003' };
serve('/tmp/build/master', 4001); serve('/tmp/build/texts', 4002); serve('/tmp/build/after', 4003);
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` -> ${more}`}`); };
const DESKTOP = { width: 1366, height: 900 }, PHONE = { width: 390, height: 844 }, TABLET = { width: 820, height: 1100 };
async function open(build, path, viewport = DESKTOP, language = 'pt', theme = 'light') {
  const phone = viewport !== DESKTOP;
  const context = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: theme, isMobile: phone, hasTouch: phone });
  await context.addInitScript(([l, session]) => { localStorage.setItem('thinklab.language', l); sessionStorage.setItem('thinklab.session', session); }, [language, JSON.stringify({ organisationId: '11111111-2222-3333-4444-555555555555', executor: ME })]);
  const page = await context.newPage();
  page.on('pageerror', (error) => check(`${build} ${path}: no error on the page`, false, String(error)));
  await page.goto(URLS[build] + path);
  await page.waitForLoadState('networkidle');
  return page;
}
const PAGES = ['/capacity', '/backups', '/patches', '/recovery', '/licenses', '/cloud-costs', '/vendors', '/network', '/health', '/cloud-inventory', '/procurement', '/assets', '/stock', '/incidents', '/problems', '/knowledge', '/requests', '/approvals', '/integrations'];
const PLAIN = ['/topology', '/alerts', '/audit', '/discovery', '/plan', '/quick-install', '/promises'];
const words = (page) => page.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' ').trim());
const fields = (page) => page.evaluate(() => [...document.querySelectorAll('main input, main select, main textarea, main button')].map((e) => [e.tagName, e.type, e.getAttribute('aria-label') ?? '', e.disabled, e.maxLength ?? '', e.placeholder ?? ''].join('|')).join('\n'));
const difference = (a, b) => { const x = a.split(/ |\n/), y = b.split(/ |\n/); const i = x.findIndex((w, n) => w !== y[n]); return `"${x.slice(Math.max(0, i - 4), i + 8).join(' ')}" / "${y.slice(Math.max(0, i - 4), i + 8).join(' ')}"`; };
const firstItem = async (page, path) => {
  if (path === '/approvals') await page.getByRole('tab').nth(1).click();
  const row = page.locator(path === '/integrations' ? 'table >> nth=1' : '.split table').locator('tbody tr').first().locator('button.link').first();
  await row.waitFor();
  return row;
};

// 1. The screens say the same as before, with the first three items open one after the other, and with the form that makes a new one.
for (const language of ['pt', 'en']) {
  for (const path of [...PAGES, ...PLAIN]) {
    const seen = {};
    for (const build of ['texts', 'after']) {
      const page = await open(build, path, DESKTOP, language);
      seen[build] = [['the page', await words(page), await fields(page)]];
      if (PAGES.includes(path)) {
        await firstItem(page, path);
        for (const row of [0, 1, 2]) {
          await page.locator(path === '/integrations' ? 'table >> nth=1' : '.split table').locator('tbody tr').nth(row).locator('button.link').first().click();
          await page.waitForTimeout(150);
          await page.waitForLoadState('networkidle');
          await page.locator('aside.detail .audit, aside.detail h3').last().waitFor();
          seen[build].push([`item ${row + 1}`, await words(page), await fields(page)]);
        }
      }
      const create = page.locator('.page-head button.primary').first();
      if (await create.count() && await create.isEnabled()) { await create.click(); await page.waitForTimeout(400); await page.waitForLoadState('networkidle'); seen[build].push(['the form', await words(page), await fields(page)]); }
      await page.context().close();
    }
    seen.texts.forEach(([part, text, inputs], i) => {
      check(`${language} ${path} ${part}: the same words`, text === seen.after[i]?.[1], difference(text, seen.after[i]?.[1] ?? ''));
      check(`${language} ${path} ${part}: the same fields and buttons`, inputs === seen.after[i]?.[2], difference(inputs, seen.after[i]?.[2] ?? ''));
    });
  }
}

// 2. On a phone the detail is over the list, closes with the button and with going back, and a reload keeps it.
for (const path of PAGES) {
  const page = await open('after', path, PHONE);
  const row = await firstItem(page, path);
  await row.scrollIntoViewIfNeeded();
  const scrolled = await page.evaluate(() => scrollY);
  await row.tap();
  const panel = page.locator('aside.detail');
  await panel.waitFor(); await page.waitForTimeout(150);
  await page.waitForLoadState('networkidle');
  const box = await panel.boundingBox();
  check(`${path} on a phone: over the whole screen`, box.x === 0 && box.y === 0 && box.width === 390 && box.height === 844, JSON.stringify(box));
  check(`${path} on a phone: nothing sticks out sideways`, await panel.evaluate((e) => e.scrollWidth <= e.clientWidth), await panel.evaluate((e) => `${e.scrollWidth} > ${e.clientWidth}`));
  await panel.evaluate((e) => { e.scrollTop = e.scrollHeight; });
  const close = panel.getByRole('button', { name: 'Fechar' });
  const at = await close.boundingBox();
  check(`${path} on a phone: Close stays in view and is big enough`, at && at.y >= 0 && at.y < 40 && at.height >= 36, JSON.stringify(at));
  const address = page.url();
  check(`${path}: the item is in the address`, /[?&](item|connection)=/.test(address), address);
  await page.reload(); await page.waitForLoadState('networkidle');
  check(`${path}: a reload keeps it open`, await panel.count() === 1);
  await page.goBack(); await page.waitForTimeout(100);
  check(`${path}: going back closes it and stays on the page`, await panel.count() === 0 && page.url().includes(path), page.url());
  const again = await firstItem(page, path);
  await again.tap(); await panel.waitFor(); await close.tap(); await page.waitForTimeout(100);
  check(`${path}: Close closes it`, await panel.count() === 0);
  if (path === '/incidents') check('the list is where it was', Math.abs((await page.evaluate(() => scrollY)) - scrolled) < 5, `${scrolled} ${await page.evaluate(() => scrollY)}`);
  await page.context().close();
}
{
  const page = await open('after', '/incidents', TABLET);
  await (await firstItem(page, '/incidents')).tap(); await page.waitForTimeout(150); await page.waitForLoadState('networkidle');
  const box = await page.locator('aside.detail').boundingBox();
  check('on a tablet: a drawer at the right', box.width === 480 && box.x === 340, JSON.stringify(box));
  await page.screenshot({ path: 'shots/tablet-depois.png' });
  await page.locator('.split tbody tr').nth(2).locator('button.link').tap({ position: { x: 5, y: 5 } });
  check('on a tablet: the list beside the drawer still opens another', page.url().endsWith('item=p2'), page.url());
  const d = await open('after', '/incidents', DESKTOP);
  await (await firstItem(d, '/incidents')).click(); await d.waitForTimeout(150); await d.waitForLoadState('networkidle');
  await d.screenshot({ path: 'shots/computador-depois.png' });
  const t = await open('after', '/topology', PHONE);
  check('topology on a phone: its panel stays in the page', (await t.locator('aside.detail').evaluate((e) => getComputedStyle(e).position)) === 'static');
}
{
  const page = await open('after', '/incidents?item=p0', PHONE);
  const box = page.getByLabel('Nota interna (só equipe)');
  const tick = await box.boundingBox(), label = await box.locator('..').boundingBox();
  check('a checkbox in a form is beside its text', label.height < 40 && tick.x - label.x < 5, JSON.stringify([tick, label]));
}
for (const [path, name] of [['/incidents', 'incidentes'], ['/capacity', 'capacidade']]) {
  for (const [build, when] of [['master', 'antes'], ['after', 'depois']]) {
    for (const theme of ['light', 'dark']) {
      const page = await open(build, path, PHONE, 'pt', theme);
      const row = await firstItem(page, path);
      if (when === 'antes') await page.screenshot({ path: `shots/celular-${name}-lista${theme === 'dark' ? '-escuro' : ''}.png` });
      await row.tap(); await page.waitForTimeout(150); await page.waitForLoadState('networkidle'); await page.waitForTimeout(200);
      await page.screenshot({ path: `shots/celular-${name}-${when}${theme === 'dark' ? '-escuro' : ''}.png` });
    }
  }
}
console.log('no answer for:', [...missing].join(', ') || 'nothing');
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
await browser.close();
process.exit(failed ? 1 : 0);
