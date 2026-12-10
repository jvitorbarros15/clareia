import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

test('mandate timeline groups the cached history and recomputes summaries when filtered', {timeout: 5000}, async () => {
  const index = {scope: {ids: [1], months: [9, 10]}, attendance: true};
  const files = new Map<string, unknown>([
    ['/2025/index.json', index], ['/2024/index.json', index],
    ['/2025/summary.json', {people: [{id: 1, heldMonths: [9]}]}],
    ['/2024/summary.json', {people: [{id: 1}]}],
    ['/2025/deputados/1/despesas.json', [
      {month: 10, category: 'A', cents: 4_000_000}, {month: 10, category: 'B', cents: 120_000},
      {month: 9, category: 'A', cents: 9_000_000},
    ]],
    ['/2024/deputados/1/despesas.json', [{month: 9, category: 'A', cents: 500_000}]],
    ['/2025/presenca.json', {people: {1: {noData: true}}}],
    ['/2024/presenca.json', {people: {}}],
    ['/atividade/1.json', {
      votes: ['2025-10-11', '2025-10-10', '2025-10-09', '2025-10-08', '2025-10-07','2025-09-10', '2025-09-09'].map(date => ({id: date, date, category: 'Sim', description: 'Matéria'})),
      bills: [{year: 2025, type: 'PL', number: 1, summary: 'Projeto'}],
    }],
  ]);
  const requests: string[] = [];
  const people = [{id: 'one', officialId: 1}, {id: 'two', officialId: 2}];
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  let finishRender!: () => void;
  const rendered = new Promise<void>(resolve => { finishRender = resolve; });
  let html = '';
  const box = {set innerHTML(value: string) { html = value; finishRender(); }};
  runInNewContext(await readFile(new URL('../real/portal.js', import.meta.url), 'utf8'), {
    window: {
      Clareia: {
        byTotal: () => people, person: () => people[0], state: {}, parseRoute: () => null,
        escape: String, number: String, label: String, money: (cents: number) => `R$ ${cents / 100}`,
        compact: (cents: number) => `R$ ${(cents / 100_000).toLocaleString('pt-BR')} mil`,
        loadVotesIndex: async () => null,
      },
      ClareiaData: {
        years: [{year: 2024}, {year: 2025}], coverage: [0], yearBase: (year: number) => `/${year}`,
        activityUrl: (id: number) => `/atividade/${id}.json`, votesApproved: true, billsApproved: true,
        loadSuppliers: () => new Promise(() => {}),
      },
    },
    document: {
      querySelector: (selector: string) => selector === '#timeline-list' ? box : null,
      querySelectorAll: () => [],
      addEventListener: (name: string, listener: (event: unknown) => void) => {
        listeners.set(name, [...(listeners.get(name) ?? []), listener]);
      },
    },
    fetch: async (url: string) => {
      requests.push(url);
      return {ok: files.has(url), json: async () => files.get(url)};
    },
    location: {pathname: '/'}, matchMedia: () => ({matches: true, addEventListener() {}}),
    addEventListener() {}, ResizeObserver: class {},
  });
  for (const listener of listeners.get('change') ?? []) listener({target: {id: 'timeline-person', value: 'one'}});
  await rendered;

  const summaries = () => [...html.matchAll(/<details class="timeline-(?:year-group|month)"( open)?><summary(?: class="timeline-year")?>([^<]+)<\/summary>/g)]
    .map(([, open, summary]) => [Boolean(open), summary]);
  assert.deepEqual(summaries(), [
    [true, '2025 · R$ 41,2 mil · 7 votações · 1 projeto'],
    [false, 'Setembro · em revisão'],
    [true, 'Outubro · R$ 41,2 mil · 5 votações'],
    [false, 'No ano · 1 projeto'],
    [false, '2024 · R$ 5 mil'],
    [false, 'Setembro · R$ 5 mil'],
  ]);
  assert.match(html, /Setembro · em revisão<\/summary>(?:(?!<\/details>).)*data-type="votos"/);
  assert.match(html, /Gastos: R\$ 41200/);
  const october = html.match(/<details class="timeline-month" open><summary>Outubro[^]*?<\/details>/)?.[0] ?? '';
  assert.equal((october.match(/class="timeline-item" data-type="[a-z]+">/g) ?? []).length, 5);
  assert.equal((october.match(/ hidden data-extra/g) ?? []).length, 1);
  assert.match(october, /data-more="1" aria-expanded="false">Mostrar mais \(1\)<\/button>/);
  assert.doesNotMatch(html, /timeline-more/);
  assert.ok(html.indexOf('>Setembro') < html.indexOf('>Outubro'));
  assert.equal((html.match(/data-type="votos"/g) ?? []).length, 7);

  const toggle = (type: string) => {
    for (const listener of listeners.get('click') ?? []) listener({target: {
      closest: (selector: string) => selector.includes('[data-p],') ? {dataset: {p: 'timeline-type', type}} : null,
    }});
  };
  const loaded = requests.length;
  toggle('gastos');
  assert.deepEqual(summaries(), [
    [true, '2025 · 7 votações · 1 projeto'],
    [false, 'Setembro · 2 votações'],
    [true, 'Outubro · 5 votações'],
    [false, 'No ano · 1 projeto'],
  ]);
  toggle('votos');
  assert.deepEqual(summaries(), [[true, '2025 · 1 projeto'], [true, 'No ano · 1 projeto']]);
  assert.equal(requests.length, loaded);
});
