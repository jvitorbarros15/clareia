import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as ClareiaView from '../src/view.ts';

const [dataJs, appJs, pagesJs] = await Promise.all(
  ['data', 'app', 'pages'].map(name => fs.readFile(new URL(`../real/${name}.js`, import.meta.url), 'utf8')),
);
const scopeMonths = [1, 2];
const full = scopeMonths.map(month => ({ month, exercise: 'full' }));
const partial = [full[0], { month: 2, exercise: 'partial' }];
const review = [full[0], { ...full[1], exerciseReview: true }];

test('fullExercise requires every scope month to be full and confirmed', () => {
  assert.equal(ClareiaView.fullExercise(full, scopeMonths), true);
  for (const months of [partial, review, full.slice(0, 1), [], null, undefined]) {
    assert.equal(ClareiaView.fullExercise(months, scopeMonths), false);
  }
});

async function bootAppJs(search: string, allExcluded = false) {
  const year = 2025;
  const people = ['Ana SP', 'Bruno RJ', 'Carla SP', 'Davi RJ'].map((name, i) => ({ id: i + 1, name, uf: name.slice(-2) }));
  const totals = [50000, 20000, 10000, 5000];
  const exercise = [allExcluded ? undefined : full, allExcluded ? review : full, partial, review];
  const responses = new Map<string, unknown>([
    ['/manifest.json', { base: 'fixture', defaultYear: year, years: [{ year, months: scopeMonths, partial: true }] }],
    ['/fixture/index.json', { scope: { year, months: scopeMonths, ids: people.map(p => p.id) }, people, snapshotId: 'snap1234567890', validation: { limitations: [] }, collectedAt: '2025-03-01T00:00:00Z' }],
    ['/fixture/summary.json', { publicationId: 'fixture', minMonths: 2, categories: ['TEST'], people: people.map(({ id }, i) => ({
      id, cents: totals[i], categories: [{ category: 'TEST', cents: totals[i], records: 1 }], comparable: true,
      exercisedMonths: 2, noExercise: false, heldMonths: [], months: exercise[i],
    })) }],
    ['/fixture/fornecedores.json', { publicationId: 'fixture', categories: ['TEST'], suppliers: ['Fornecedor'], people: Object.fromEntries(people.map(({ id }, i) => [id, [[1, 0, 0, totals[i], 1]]])) }],
  ]);

  let location = new URL(search, 'https://clareia.test');
  const clickListeners: ((event: unknown) => void)[] = [];
  const elements = new Map<string, ReturnType<typeof box>>();
  const box = () => ({ innerHTML: '', value: '', dataset: {}, setAttribute() {}, addEventListener() {}, append() {}, before() {}, remove() {} });
  const element = (selector: string) => {
    if (!elements.has(selector)) elements.set(selector, box());
    return elements.get(selector)!;
  };
  const downloads: Blob[] = [];
  const win = { addEventListener() {} };
  const sandbox = vm.createContext({
    window: win, get location() { return location; },
    history: { replaceState(_state: unknown, _title: string, href: string) { location = new URL(href, location); } },
    ClareiaView, URLSearchParams, Blob,
    URL: class extends URL {
      static createObjectURL(blob: Blob) { downloads.push(blob); return 'blob:test'; }
      static revokeObjectURL() {}
    },
    CustomEvent: class {}, matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 0, setTimeout: () => 0, clearTimeout() {},
    fetch: async (url: string) => ({ ok: responses.has(url), json: async () => responses.get(url) }),
    document: {
      body: { ...box(), appendChild(el: { src: string; onload: () => void }) {
        if (el.src === '/app.js') vm.runInContext(appJs, sandbox);
        el.onload();
      } },
      getElementById: (id: string) => element(`#${id}`),
      querySelector: (selector: string) => /^[#.][\w-]+$/.test(selector) ? element(selector) : null,
      querySelectorAll: () => [],
      createElement: () => ({ ...box(), click() {} }),
      addEventListener(type: string, listener: (event: unknown) => void) { if (type === 'click') clickListeners.push(listener); },
      dispatchEvent() {},
    },
  });
  vm.runInContext(pagesJs, sandbox);
  await vm.runInContext(dataJs, sandbox);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.doesNotMatch(element('#app').innerHTML, /Este recorte não está disponível/);
  return {
    html: () => element('#rank-slot').innerHTML || element('#app').innerHTML,
    answer: () => element('#answer-slot').innerHTML,
    downloads,
    click(dataset: Record<string, string>) {
      const target = { tagName: 'BUTTON', dataset, closest: (selector: string) => selector.startsWith('[data-action]') ? target : null };
      for (const listener of clickListeners) listener({ target, preventDefault() {} });
    },
  };
}

const cardIds = (html: string) => [...html.matchAll(/class="rank-card editorial-card" data-person="(\d+)"/g)].map(m => m[1]);
const barIds = (html: string) => [...html.matchAll(/class="bar-row" data-action="evidence" data-id="(\d+)"/g)].map(m => m[1]);

test('Menos gastos shares the eligible pool across cards, bars, metrics, UF and CSV', async () => {
  const app = await bootAppJs('?aba=menos&q=Quem+gastou+menos%3F');
  assert.deepEqual(cardIds(app.html()), ['2', '1']);
  assert.deepEqual(barIds(app.html()), ['2', '1']);
  assert.deepEqual([...app.answer().matchAll(/<b>([^<]+)<\/b>/g)].map(m => m[1]), ['Bruno RJ', 'Ana SP']);
  assert.match(app.html(), /4 de 4 deputados/);
  assert.match(app.html(), /class="menos-rule">[^<]+2 deputados ficaram de fora\.<\/p>/);

  app.click({ metric: 'mensal' });
  assert.deepEqual(cardIds(app.html()), ['2', '1']);
  assert.deepEqual(barIds(app.html()), ['2', '1']);
  app.click({ action: 'csv-ranking' });
  assert.equal(app.downloads.length, 1);
  const rows = (await app.downloads[0].text()).split('\r\n').slice(1);
  assert.deepEqual(rows.map(row => row.split(';')[5]), ['"2"', '"1"']);

  const sp = await bootAppJs('?aba=menos&uf=SP');
  assert.deepEqual(cardIds(sp.html()), ['1']);
  assert.deepEqual(barIds(sp.html()), ['1']);
  assert.match(sp.html(), /class="menos-rule">[^<]+1 deputado ficou de fora\.<\/p>/);

  app.click({ tab: 'gastos' });
  assert.deepEqual(barIds(app.html()), ['1', '2', '3', '4']);
  assert.doesNotMatch(app.html(), /class="menos-rule"/);
});

test('Menos gastos shows the empty state and hides the bar section when everyone is excluded', async () => {
  const app = await bootAppJs('?aba=menos', true);
  assert.match(app.html(), /<div class="empty-state"><b>Nenhum deputado com exercício completo e confirmado neste recorte\.<\/b><\/div>/);
  assert.doesNotMatch(app.html(), /class="bar-section"|data-action="csv-ranking"/);

  const asked = await bootAppJs('?aba=menos&q=Quem+gastou+menos%3F', true);
  assert.match(asked.answer(), /Nenhum deputado com exercício completo e confirmado neste recorte\./);
});
