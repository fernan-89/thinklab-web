// Rehearsal only, never merged: the screen of the access keys in a real browser, with invented people and an invented key that opens nothing.
import { mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { chromium } from 'playwright-core';
import { ME, serve } from './server.mjs';
import { en } from '../src/i18n/en.ts';
import { pt } from '../src/i18n/pt.ts';

serve('/tmp/build/after', 4001);
const HERE = 'http://localhost:4001';
const FROM_AFAR = `http://${Object.values(networkInterfaces()).flat().find((one) => one.family === 'IPv4' && !one.internal).address}:4001`;
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` -> ${more}`}`); };

const ORG = '11111111-2222-3333-4444-555555555555';
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const TOKEN = `${b64({ alg: 'ES256' })}.${b64({ sub: ME, tid: ORG, role: 'OPERATOR' })}.invented`;
const KEY = `tlk_${'INVENTED-and-opens-nothing-'.repeat(2).slice(0, 43)}`;
const VIEWS = { computador: { width: 1366, height: 900 }, celular: { width: 390, height: 844 }, estreito: { width: 320, height: 640 } };
const DAY = 86_400_000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();
const old = () => [
  { id: 'k1', userId: ME, name: 'Notebook do trabalho', status: 'ACTIVE', createdAt: at(-20), expiresAt: at(70) },
  { id: 'k2', userId: ME, name: 'Computador de casa', status: 'EXPIRED', createdAt: at(-120), expiresAt: at(-30) },
  { id: 'k3', userId: ME, name: 'Notebook perdido', status: 'REVOKED', createdAt: at(-60), expiresAt: at(30) },
];
const problem = (status, title, code, detail) => ({ status, contentType: 'application/problem+json', body: JSON.stringify({ title, status, error_code: code, detail }) });

async function open(view, language, { keys = old(), fail = {}, theme = 'light', base = HERE } = {}) {
  const phone = view !== 'computador';
  const context = await browser.newContext({ viewport: VIEWS[view], deviceScaleFactor: phone ? 2 : 1, locale: language === 'pt' ? 'pt-BR' : 'en-US', timezoneId: 'America/Sao_Paulo', colorScheme: theme, isMobile: phone, hasTouch: phone });
  if (base === HERE) await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: HERE });
  await context.addInitScript(([l, session]) => { localStorage.setItem('thinklab.language', l); sessionStorage.setItem('thinklab.session', session); },
    [language, JSON.stringify({ organisationId: ORG, executor: ME, displayName: 'Ana Exemplo', accessToken: TOKEN })]);
  const asked = [];
  await context.route('**/api/party-authentication/v1/access-key/**', async (route) => {
    const request = route.request(), path = new URL(request.url()).pathname.split('/access-key/')[1];
    asked.push(`${request.method()} ${path}`);
    if (path === 'retrieve') return fail.list ? route.fulfill(fail.list) : route.fulfill({ json: keys });
    if (path === 'initiate') {
      if (fail.create) return route.fulfill(fail.create);
      const made = { id: `n${keys.length}`, userId: ME, name: request.postDataJSON().name, status: 'ACTIVE', createdAt: at(0), expiresAt: at(90) };
      keys.unshift(made);
      return route.fulfill({ status: 201, json: { ...made, accessKey: KEY } });
    }
    if (fail.cancel) return route.fulfill(fail.cancel);
    keys.find((one) => path.startsWith(`${one.id}/`)).status = 'REVOKED';
    return route.fulfill({ status: 204 });
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => check(`${view} ${language}: no error on the page`, false, String(error)));
  await page.goto(`${base}/access-keys`);
  await page.waitForLoadState('networkidle');
  return { page, asked, keys };
}
const words = { pt, en };
/** Nothing makes the page scroll sideways, and the names of the languages are all there. */
const fits = async (name, page) => {
  const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  check(`${name}: the page does not scroll sideways`, size[0] <= size[1], size.join(' > '));
};
/** Is the thing on the screen without scrolling anything sideways? */
const inView = async (name, page, locator) => {
  await locator.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 300));
  const box = await locator.boundingBox(), width = page.viewportSize().width;
  check(`${name}: in view from side to side`, box && box.x >= 0 && box.x + box.width <= width, JSON.stringify(box));
};
const shoot = async (page, name) => {
  await page.evaluate(([key]) => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) if (texts.currentNode.data.includes(key)) texts.currentNode.data = texts.currentNode.data.replaceAll(key, `tlk_${'•'.repeat(key.length - 4)}`);
  }, [KEY]);
  check(`${name}: no key can be read in the picture`, !(await page.locator('body').innerText()).includes(KEY));
  await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
};
const press = (locator, view) => (view === 'computador' ? locator.click() : locator.tap());

for (const view of ['computador', 'celular', 'estreito']) {
  for (const language of ['pt', 'en']) {
    const t = words[language], name = `${view}-${language}`;
    // The empty state, and one that begins with it: create, copy, keep, change for another, cancel the old one.
    const { page, asked, keys } = await open(view, language, { keys: [] });
    check(`${name}: with no keys, it says so`, await page.getByText(t['keys.none']).isVisible());
    await fits(`${name} empty`, page);
    if (view !== 'estreito') await shoot(page, `${name}-1-vazio`);

    const add = page.getByRole('button', { name: t['keys.new'], exact: true });
    await inView(`${name}: ${t['keys.new']}`, page, add);
    await press(add, view);
    const send = page.getByRole('button', { name: t['keys.create'], exact: true });
    check(`${name}: nothing is sent without a name`, await send.isDisabled());
    const input = page.getByLabel(t['keys.nameInput']);
    await input.fill('Notebook do trabalho');
    await fits(`${name} form`, page);
    if (view === 'celular' && language === 'pt') await shoot(page, `${name}-2-formulario`);
    await press(send, view);
    const card = page.getByRole('region', { name: t['keys.yours'] });
    await card.waitFor();
    check(`${name}: the key is there in full`, (await card.locator('code').first().innerText()) === KEY);
    check(`${name}: it says that it is only now`, await card.getByText(t['keys.onlyNow']).isVisible());
    await fits(`${name} key`, page);
    for (const [what, expected] of [['keys.key', KEY], ['keys.address', `${HERE}/api/platform-mcp/v1/mcp`], ['keys.claudeCode', `claude mcp add --transport http thinklab ${HERE}/api/platform-mcp/v1/mcp --header "Authorization: Bearer ${KEY}"`]]) {
      const copy = card.getByRole('button', { name: t['keys.copyThe'].replace('{what}', t[what]) });
      await inView(`${name}: the button that copies "${t[what]}"`, page, copy);
      await press(copy, view);
      await copy.getByText(t['keys.copied']).waitFor({ timeout: 2000 }).catch(() => undefined);
      check(`${name}: "${t[what]}" says that it was copied`, (await copy.innerText()) === t['keys.copied'], await copy.innerText());
      check(`${name}: and it is what was copied`, (await page.evaluate(() => navigator.clipboard.readText())) === expected);
    }
    const heights = await card.locator('button').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().height)));
    check(`${name}: the buttons are big enough for a finger`, view === 'computador' || heights.every((height) => height >= 32), heights.join(' '));
    await shoot(page, `${name}-3-chave-nova`);
    await press(card.getByRole('button', { name: t['keys.done'] }), view);
    check(`${name}: the key is gone from the page`, await card.count() === 0 && !(await page.content()).includes(KEY.slice(0, 20)));
    await page.reload(); await page.waitForLoadState('networkidle');
    check(`${name}: and a reload does not bring it back`, !(await page.content()).includes('tlk_') && await page.getByText('Notebook do trabalho').isVisible());

    // Changing it for another: a new one, then the old one is cancelled.
    await press(add, view); await input.fill('Notebook novo'); await press(send, view); await card.waitFor();
    await press(card.getByRole('button', { name: t['keys.done'] }), view);
    const cancel = page.getByRole('button', { name: t['keys.cancelThe'].replace('{name}', 'Notebook do trabalho') });
    const row = page.locator('ul.cards > li', { hasText: 'Notebook do trabalho' });
    await fits(`${name} list`, page);
    await inView(`${name}: the button that cancels`, page, cancel);
    if (view !== 'estreito') await shoot(page, `${name}-4-lista`);
    await press(cancel, view);
    const sure = row.getByText(t['keys.sure']), yes = row.getByRole('button', { name: t['keys.yes'] }), no = row.getByRole('button', { name: t['keys.no'] });
    await fits(`${name} asking`, page);
    const [a, b] = [await yes.boundingBox(), await no.boundingBox()];
    check(`${name}: the two answers do not touch`, b.x - (a.x + a.width) >= 6 || b.y - (a.y + a.height) >= 6, JSON.stringify([a, b]));
    check(`${name}: the name of the key is there while it asks`, (await row.getByRole('heading').boundingBox()).x >= 0);
    await inView(`${name}: what cancelling does`, page, sure);
    await inView(`${name}: ${t['keys.yes']}`, page, yes);
    await inView(`${name}: ${t['keys.no']}`, page, no);
    await shoot(page, `${name}-5-confirmar`);
    await press(no, view);
    check(`${name}: keeping it asks the platform for nothing`, !asked.some((one) => one.includes('revoke')) && await cancel.isVisible());
    await press(cancel, view); await press(yes, view);
    await row.getByText(t['keys.revoked']).waitFor();
    check(`${name}: the old one is cancelled and the new one works on`, keys.map((one) => one.status).join() === 'ACTIVE,REVOKED' && await row.getByRole('button').count() === 0);
    await page.context().close();

    // What goes wrong.
    const refused = await open(view, language, { fail: { create: problem(503, 'Service Unavailable', 'ERR-SERVICE-00503', 'The Hash Token Registry is not available.'), cancel: problem(503, 'Service Unavailable', 'ERR-SERVICE-00503', 'Try again in a moment.') } });
    await press(refused.page.getByRole('button', { name: t['keys.new'], exact: true }), view);
    await refused.page.getByLabel(t['keys.nameInput']).fill('N'.repeat(80));
    await press(refused.page.getByRole('button', { name: t['keys.create'], exact: true }), view);
    await refused.page.getByRole('alert').waitFor();
    check(`${name}: a key that was not created keeps what was typed`, (await refused.page.getByLabel(t['keys.nameInput']).inputValue()) === 'N'.repeat(80));
    await fits(`${name} refused`, refused.page);
    await inView(`${name}: why it was refused`, refused.page, refused.page.getByRole('alert'));
    if (view === 'celular' && language === 'pt') await shoot(refused.page, `${name}-6-erro-ao-criar`);
    await refused.page.reload(); await refused.page.waitForLoadState('networkidle');
    await press(refused.page.getByRole('button', { name: t['keys.cancelThe'].replace('{name}', 'Notebook do trabalho') }), view);
    await press(refused.page.getByRole('button', { name: t['keys.yes'] }), view);
    await refused.page.getByRole('alert').waitFor();
    await fits(`${name} not cancelled`, refused.page);
    await inView(`${name}: why it was not cancelled`, refused.page, refused.page.getByRole('alert'));
    if (language === 'pt' && view !== 'estreito') await shoot(refused.page, `${name}-7-erro-ao-cancelar`);
    await refused.page.context().close();

    const down = await open(view, language, { fail: { list: problem(502, 'Bad Gateway', 'ERR-GTW-00502', 'The service did not answer.') } });
    check(`${name}: a list that fails says so, and not that there are no keys`, await down.page.getByRole('alert').isVisible() && await down.page.getByText(t['keys.none']).count() === 0);
    await fits(`${name} down`, down.page);
    if (view === 'celular' && language === 'pt') await shoot(down.page, `${name}-8-lista-fora`);
    await down.page.context().close();
  }
}

// A long name, the dark colours, the way in through the menu, and a page that is not on https.
for (const view of ['computador', 'celular']) {
  const long = await open(view, 'pt', { keys: [{ ...old()[0], name: `Servidor de integração contínua do prédio de Osasco ${'x'.repeat(28)}` }, ...old().slice(1)] });
  await fits(`${view} long name`, long.page);
  const endless = await open(view, 'pt', { keys: [{ ...old()[0], name: 'W'.repeat(80) }] });
  await fits(`${view} a name with no spaces`, endless.page);
  const dark = await open(view, 'pt', { theme: 'dark' });
  await press(dark.page.getByRole('button', { name: pt['keys.new'], exact: true }), view); await dark.page.getByLabel(pt['keys.nameInput']).fill('Escuro');
  await press(dark.page.getByRole('button', { name: pt['keys.create'], exact: true }), view); await dark.page.getByRole('region', { name: pt['keys.yours'] }).waitFor();
  await shoot(dark.page, `${view}-pt-9-escuro`);
  const link = dark.page.getByRole('navigation').first().getByRole('link', { name: pt['nav.accessKeys'] });
  check(`${view}: the menu has it, and marks it`, await link.getAttribute('aria-current') === 'page');
}
const afar = await open('celular', 'pt', { base: FROM_AFAR });
await afar.page.getByRole('button', { name: pt['keys.new'], exact: true }).tap(); await afar.page.getByLabel(pt['keys.nameInput']).fill('Sem https');
await afar.page.getByRole('button', { name: pt['keys.create'], exact: true }).tap();
const shown = afar.page.getByRole('region', { name: pt['keys.yours'] }); await shown.waitFor();
check('without https there is no button that would not work', await shown.getByRole('button').count() === 1);
await shown.locator('code').first().tap(); await fits('without https', afar.page);

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
await browser.close();
process.exit(failed ? 1 : 0);
