import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import * as ClareiaView from '../src/view.ts';

const DATA_JS = await fs.readFile(path.join(import.meta.dirname, '..', 'real', 'data.js'), 'utf8');
const APP_JS = await fs.readFile(path.join(import.meta.dirname, '..', 'real', 'app.js'), 'utf8');
const SEARCH_JS = await fs.readFile(path.join(import.meta.dirname, '..', 'real', 'search.js'), 'utf8');
const KEY_VOTES_JS = await fs.readFile(path.join(import.meta.dirname, '..', 'real', 'key-votes.js'), 'utf8');
const PORTAL_JS = await fs.readFile(path.join(import.meta.dirname, '..', 'real', 'portal.js'), 'utf8');
const PAGES_JS = await fs.readFile(path.join(import.meta.dirname, '..', 'real', 'pages.js'), 'utf8');

const flush = async () => { for (let i = 0; i < 8; i++) await new Promise<void>(r => setImmediate(r)); };

type AppFetch = (url: string) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>;

function bootAppJs(opts: {
  search?: string;
  senators?: boolean;
  includeAmendmentsUrls?: boolean;
  fetchImpl?: AppFetch;
  portal?: boolean;
  searchName?: string;
  attendance?: boolean;
  billsApproved?: boolean;
  withoutData?: number[];
  years?: { year: number | string; months: number[]; partial: boolean }[];
} = {}) {
  const origin = 'https://clareia.test';
  const loc = { origin, pathname: '/', search: opts.search ?? '', href: '', assign(input: URL) { setUrl(input); } };
  const setUrl = (input: string | URL) => { const u = new URL(String(input), origin); loc.pathname = u.pathname; loc.search = u.search; loc.href = u.href; };
  setUrl('/' + (opts.search ?? ''));
  const year = new URLSearchParams(loc.search).get('ano') ?? '2025';
  const historyStack: { state: unknown; href: string }[] = [{ state: null, href: loc.href }];
  let historyIdx = 0;
  const winListeners = new Map<string, { fn: (ev?: unknown) => void; once?: boolean }[]>();
  const docListeners = new Map<string, ((ev: unknown) => void)[]>();
  const fireWin = (type: string) => {
    const list = winListeners.get(type) ?? [];
    winListeners.set(type, list.filter(x => !x.once));
    for (const item of list) item.fn();
  };
  const history = {
    get state() { return historyStack[historyIdx]?.state ?? null; },
    replaceState(st: unknown, _t: string, url?: string | URL | null) { if (url != null) setUrl(url); historyStack[historyIdx] = { state: st, href: loc.href }; },
    pushState(st: unknown, _t: string, url?: string | URL | null) { if (url != null) setUrl(url); historyStack.length = historyIdx + 1; historyStack.push({ state: st, href: loc.href }); historyIdx = historyStack.length - 1; },
    go(delta: number) { historyIdx = Math.max(0, Math.min(historyStack.length - 1, historyIdx + delta)); setUrl(historyStack[historyIdx].href); queueMicrotask(() => fireWin('popstate')); },
    back() { history.go(-1); },
  };
  const dialogListeners = new Map<string, (() => void)[]>();
  const dialog = {
    open: false,
    scrollTop: 0,
    classList: { remove() {}, add() {}, toggle() {} },
    showModal() { this.open = true; },
    close() { if (!this.open) return; this.open = false; for (const fn of dialogListeners.get('close') ?? []) fn(); },
    contains() { return false; },
    addEventListener(type: string, fn: () => void) { const list = dialogListeners.get(type) ?? []; list.push(fn); dialogListeners.set(type, list); },
  };
  const makeBox = () => ({
    id: '', className: '', innerHTML: '', textContent: '', hidden: false, value: '', href: '', download: '',
    attrs: {} as Record<string, string>,
    classList: { remove() {}, toggle() {} },
    dataset: {} as Record<string, string>,
    setAttribute(k: string, v: string) { this.attrs[k] = String(v); },
    removeAttribute(k: string) { delete this.attrs[k]; },
    closest() { return null; },
    matches() { return false; },
    focus(_opts?: unknown) {},
    scrollIntoView(_opts?: unknown) {},
    insertAdjacentHTML(_position: string, html: string) { this.innerHTML += html; },
    before() {},
    click() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 40 }; },
  });
  type MockBox = ReturnType<typeof makeBox>;
  const bodyEl = makeBox();

  let detailHtml = '';
  let profileAmendmentsEl: MockBox | null = null;
  let partyVotesEl: MockBox | null = null;
  let scrolledToAmendments = false;
  const syncProfileAmendments = (html: string) => {
    const m = /<section\b[^>]*id="profile-amendments"[^>]*data-amendments-run="(\d+)"[^>]*>([\s\S]*?)<\/section>/.exec(html);
    if (!m) { profileAmendmentsEl = null; return; }
    let inner = m[2];
    const box = makeBox();
    box.id = 'profile-amendments';
    box.dataset = { amendmentsRun: m[1] };
    box.scrollIntoView = () => { scrolledToAmendments = true; };
    Object.defineProperty(box, 'innerHTML', {
      get() { return inner; },
      set(v: string) {
        inner = v;
        detailHtml = detailHtml.replace(
          /(<section\b[^>]*id="profile-amendments"[^>]*>)[\s\S]*?(<\/section>)/,
          (_m: string, open: string, close: string) => `${open}${v}${close}`,
        );
      },
      enumerable: true,
      configurable: true,
    });
    profileAmendmentsEl = box;
  };
  const detailBody = makeBox();
  Object.defineProperty(detailBody, 'innerHTML', {
    get() { return detailHtml; },
    set(v: string) { detailHtml = v; syncProfileAmendments(v); partyVotesEl = v.includes('id="party-vote-history"') ? makeBox() : null; },
    enumerable: true,
    configurable: true,
  });

  const elements: Record<string, MockBox> = {
    '#app': makeBox(), '#main': makeBox(), '#universo': makeBox(), '#answer-slot': makeBox(), '#rank-slot': makeBox(),
    '#editorial-feature': makeBox(), '#hero-portrait': makeBox(), '#query': makeBox(), '#suggestions': makeBox(), '#search-examples': makeBox(),
    '.search-wrap': makeBox(), '.editorial-search-examples': makeBox(), '.header-search': makeBox(),
    '#detail-title': makeBox(), '#detail-body': detailBody, '#detail .close-button': makeBox(), '#toast': makeBox(), '.footer': makeBox(),
  };

  let scopeChip: MockBox | null = null;
  const blobs = new Map<string, string>();
  const downloads: { filename: string; text: string }[] = [];
  let blobSeq = 0;

  class MockBlob {
    text: string;
    constructor(parts: string[]) { this.text = parts.join(''); }
  }
  const MockURL = new Proxy(URL, {
    get(target, prop, receiver) {
      if (prop === 'createObjectURL') return (b: MockBlob) => { const id = `blob:test-${++blobSeq}`; blobs.set(id, b.text); return id; };
      if (prop === 'revokeObjectURL') return (id: string) => { blobs.delete(id); };
      return Reflect.get(target, prop, receiver);
    },
  });

  const people = [
    { id: '1', officialId: 1, name: 'Ana Souza', photo: null, sourceUrl: '', social: [], uf: 'SP', ufNote: null, party: 'PL', partyNote: null, partyInReview: false, lastConfirmedParty: null, profileFetchedAt: '2025-03-01T00:00:00Z', months: 1, exercisedMonths: 1, noExercise: false, heldMonths: [], exerciseReviewMonths: [], comparable: true, use: { status: 'unconfirmed', counted: [], excluded: [], outside: [], missing: [1] }, projects: null, approved: null, votes: null, cells: [{ month: 0, category: 'TEST', supplier: 'EMPRESA LTDA', amount: 50000, count: 1 }], total: 50000 },
    { id: '2', officialId: 2, name: 'Bruno Lima', photo: null, sourceUrl: '', social: [], uf: 'RJ', ufNote: null, party: 'PT', partyNote: null, partyInReview: false, lastConfirmedParty: null, profileFetchedAt: '2025-03-01T00:00:00Z', months: 1, exercisedMonths: 1, noExercise: false, heldMonths: [], exerciseReviewMonths: [], comparable: true, use: { status: 'unconfirmed', counted: [], excluded: [], outside: [], missing: [1] }, projects: null, approved: null as number | null, votes: null, cells: [{ month: 0, category: 'TEST', supplier: 'EMPRESA LTDA', amount: 20000, count: 1 }], total: 20000 },
    { id: '3', officialId: 3, name: 'Carla Dias', photo: null, sourceUrl: '', social: [], uf: 'SP', ufNote: null, party: 'MDB', partyNote: null, partyInReview: false, lastConfirmedParty: null, profileFetchedAt: '2025-03-01T00:00:00Z', months: 1, exercisedMonths: 1, noExercise: false, heldMonths: [], exerciseReviewMonths: [], comparable: true, use: { status: 'unconfirmed', counted: [], excluded: [], outside: [], missing: [1] }, projects: null, approved: null, votes: null, cells: [{ month: 0, category: 'TEST', supplier: 'EMPRESA LTDA', amount: 10000, count: 1 }], total: 10000 },
  ];
  if (opts.searchName) people[0].name = opts.searchName;

  const includeUrls = opts.includeAmendmentsUrls !== false;
  const categories = ['TEST'];
  const clareiaData: Record<string, unknown> = {
    minMonths: 1, ceiling: null, coverageApproved: false, billsApproved: opts.billsApproved ?? false, votesApproved: false, billsYears: opts.billsApproved ? [2023, 2024, 2025] : [], votesYears: [],
    label: (c: string) => c, dataset: () => people, categories, attendanceVersion: opts.attendance ? 'fixture' : null,
    monthNames: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
    index: { snapshotId: 'snap1234567890', collectedAt: '2025-03-01T00:00:00Z', publishedAt: '2025-03-01T00:00:00Z', scope: { year: 2025, months: [1], ids: [1, 2, 3] }, validation: { sourceKind: 'annual', limitations: [] }, withoutData: opts.withoutData },
    base: '/data/pub1', sharedBase: '/data/pub1', year, defaultYear: '2025', years: opts.years ?? [{ year: 2025, months: [1], partial: true }, { year: 2024, months: [1], partial: false }],
    partial: true, partialLabel: 'parcial · jan 2025', provisional: [], provisionalNote: '', ceilingPending: false, shareImages: false,
    senators: opts.senators ?? true, yearBase: () => '/data/pub1', coverage: [0],
    suppliersLoaded: () => true, loadSuppliers: () => Promise.resolve(),
    ...(includeUrls ? {
      amendmentsUrl: (id: number | string) => `/data/pub1/emendas/${id}.json`,
      amendmentsIndexUrl: () => '/data/pub1/emendas/index.json',
    } : {}),
  };

  const win: Record<string, unknown> = {
    ClareiaData: clareiaData,
    addEventListener(type: string, fn: (ev?: unknown) => void, options?: { once?: boolean }) {
      const list = winListeners.get(type) ?? []; list.push({ fn, once: options?.once }); winListeners.set(type, list);
    },
  };
  win.window = win;

  const doc = {
    title: 'Clareia: o poder, em números',
    body: bodyEl,
    activeElement: bodyEl,
    createElement(tag?: string) {
      const box = makeBox();
      if (tag === 'div') scopeChip = box;
      if (tag === 'a') box.click = () => { downloads.push({ filename: box.download, text: blobs.get(box.href) ?? '' }); };
      return box;
    },
    querySelector(sel: string) {
      if (sel === '#detail') return dialog;
      if (sel === '#scope-chip') return scopeChip;
      if (sel === '#profile-amendments') return profileAmendmentsEl;
      if (sel === '#detail #party-vote-history') return partyVotesEl;
      if (sel === '#detail [data-vote-run]') {
        const run = /data-vote-run="(\d+)"/.exec(detailHtml);
        return run ? { dataset: { voteRun: run[1] } } : null;
      }
      return elements[sel] ?? null;
    },
    querySelectorAll() { return []; },
    getElementById(id: string) {
      if (!elements['#suggestions'].innerHTML.includes(`id="${id}"`)) return null;
      const option = { id, closest: (selector: string) => selector === '#suggestions [role="option"]' ? option : null,
        click: () => this.dispatchEvent({ type: 'click', target: option }) };
      return option;
    },
    addEventListener(type: string, fn: (ev: unknown) => void) {
      const list = docListeners.get(type) ?? []; list.push(fn); docListeners.set(type, list);
    },
    dispatchEvent(event: { type: string; target?: unknown; key?: string; preventDefault?: () => void }) { for (const fn of docListeners.get(event.type) ?? []) fn(event); },
  };
  class CustomEvent { type: string; constructor(type: string) { this.type = type; } }
  const unrefTimeout = (fn: () => void, ms?: number) => {
    if (ms === 0) { queueMicrotask(fn); return; }
    const t = setTimeout(fn, ms); t.unref?.(); return t;
  };

  const requests: string[] = [];
  const fetchWrap: AppFetch = async url => {
    requests.push(url);
    if (opts.fetchImpl) return opts.fetchImpl(url);
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const sandbox: Record<string, unknown> = {
    window: win, document: doc, location: loc, history, ClareiaView, URL: MockURL, Blob: MockBlob, URLSearchParams, CustomEvent,
    matchMedia: () => ({ matches: true, addEventListener() {} }), setTimeout: unrefTimeout, clearTimeout,
    requestAnimationFrame: (fn: () => void) => setImmediate(fn),
    fetch: fetchWrap,
  };
  vm.runInNewContext(SEARCH_JS, win);
  vm.runInNewContext(PAGES_JS, sandbox);
  vm.runInNewContext(APP_JS, sandbox);
  if (opts.portal) {
    const context = vm.createContext({ ...sandbox, ResizeObserver: class {}, addEventListener: win.addEventListener });
    vm.runInContext(KEY_VOTES_JS, context);
    vm.runInContext(PORTAL_JS, context);
  }

  const clickTab = (tab: string) => {
    const target = { tagName: 'BUTTON', dataset: { tab }, closest(sel: string) { return sel.includes('[data-tab]') ? target : null; } };
    for (const fn of docListeners.get('click') ?? []) fn({ target, preventDefault() {} });
  };
  const clickHouse = (house: 'camara' | 'senado') => {
    const target = { tagName: 'BUTTON', dataset: { house }, closest(sel: string) { return sel.includes('[data-house]') ? target : null; } };
    for (const fn of docListeners.get('click') ?? []) fn({ target, preventDefault() {} });
  };
  const clickAction = (action: string, id?: string, kind?: string) => {
    const target = { tagName: 'BUTTON', dataset: { action, id, kind }, closest(sel: string) { return sel.includes('[data-action]') ? target : null; } };
    for (const fn of docListeners.get('click') ?? []) fn({ target, preventDefault() {} });
  };

  return {
    clareia: win.Clareia as {
      state: { house: string; tab: string; uf: string; year: string; category: string; metric: string; answer: { type: string; ids?: string[] } | null };
      ask: (query: string, scroll?: boolean) => void;
      profile: (id: string) => void;
      evidence: (id: string, opts?: { kind?: string }) => void;
      closeDialog: () => Promise<void>;
      refresh: () => void;
      yearCollectingNote: () => string;
      methodology: () => void;
      renderPage: (name: string) => Promise<void>;
      parseRoute: (path: string) => { type: string; id?: string; slug?: string };
      openRoute: (route: { type: string; id?: string; slug?: string }, options?: { initial?: boolean }) => void;
      scrollToSection?: (id: string) => boolean;
      landOnSection?: (id: string) => boolean;
    },
    dialog, elements, requests, downloads, location: loc, people, categories, history,
    document: doc,
    clickTab, clickHouse, clickAction,
    scrolledToAmendments: () => scrolledToAmendments,
    amendmentsHtml: () => profileAmendmentsEl?.innerHTML ?? '',
    partyVotes: () => partyVotesEl,
  };
}

test('party routes normalize case and show a party-specific missing dialog', () => {
  const app = bootAppJs({ senators: false });
  for (const [path, slug] of [['/partido/PT', 'pt'], ['/partido/uniao', 'uniao'], ['/partido/desconhecido', 'desconhecido']]) {
    const route = app.clareia.parseRoute(path);
    assert.equal(route.type, 'partido');
    assert.equal(route.slug, slug);
  }
  app.clareia.openRoute(app.clareia.parseRoute('/partido/desconhecido'));
  assert.equal(app.elements['#detail-title'].textContent, 'Partido não encontrado');
  app.clareia.openRoute(app.clareia.parseRoute('/partido/uniao'));
  assert.equal(app.elements['#detail-title'].textContent, 'Partido não encontrado');
  assert.match(app.elements['#detail-body'].innerHTML, /procure pela sigla na busca/);
});

test('party search prioritizes the party and opens the nationwide totals for the selected year', async () => {
  const app = bootAppJs({ search: '?ano=2024&uf=SP&metrica=mensal', senators: false, withoutData: [3], billsApproved: true });
  app.people[2].party = 'PT';
  app.people[1].approved = 2;
  const input = app.elements['#query'];
  input.id = 'query';
  app.document.activeElement = input;
  for (const [query, slug, label] of [
    ['pt', 'pt', 'PT (Partido dos Trabalhadores)'],
    ['partido LIBERAL', 'pl', 'PL (Partido Liberal)'],
    ['uniao', 'uniao', 'UNIÃO (União Brasil)'],
    ['podemos', 'pode', 'PODE (Podemos)'],
  ]) {
    input.value = query;
    app.document.dispatchEvent({ type: 'input', target: input });
    assert.match(app.elements['#suggestions'].innerHTML, new RegExp(`id="search-option-0"[^>]*href="/partido/${slug}\\?ano=2024"[^>]*>Partido: ${label.replace(/[()]/g, '\\$&')}`));
  }
  input.value = 'ppp gastos';
  app.document.dispatchEvent({ type: 'input', target: input });
  assert.doesNotMatch(app.elements['#suggestions'].innerHTML, /href="\/partido\/pp\b/);
  input.value = 'PARTIDO DOS TRABALHADORES';
  app.document.dispatchEvent({ type: 'submit', target: { id: 'search-form' }, preventDefault() {} });
  assert.equal(app.location.pathname + app.location.search, '/partido/pt?ano=2024');
  assert.equal(app.document.title, 'PT (Partido dos Trabalhadores): deputados e gastos | Clareia');
  const html = app.elements['#detail-body'].innerHTML;
  assert.match(html, /2 deputados no partido ao fim de 2024/);
  assert.match(html, /Gastos da cota parlamentar · 2024/);
  assert.match(html, /R\$\s200,00/);
  assert.match(html, /1 deputado sem dados neste ano não entra na soma/);
  assert.match(html, /data-action="profile" data-id="2"/);
  assert.doesNotMatch(html, /data-action="profile" data-id="3"/);
  assert.match(html, /2023–2025/);
  assert.match(html, /2 projetos/);
  assert.match(html, /1 deputado sem dados de projetos não entra na soma/);
  await app.clareia.closeDialog();
  assert.equal(app.location.pathname, '/');
});

test('the votes list shows the Clareia note above the official reference when available', async () => {
  const votes = [
    { id: '123-456', note: 'Reduz <custos> & amplia o acesso', objects: [{ title: 'PLP 186/2026 <teste>' }] },
    { id: '123-457', objects: [{ title: 'PL 2/2026' }] },
  ];
  const app = bootAppJs({ senators: false, fetchImpl: async url => ({
    ok: url.endsWith('/votacoes/index.json'), json: async () => ({ votes }),
  }) });
  app.clareia.openRoute(app.clareia.parseRoute('/votacoes'));
  await flush();
  const html = app.elements['#detail-body'].innerHTML;
  assert.match(html, /<span class="vote-note-label">Nota do Clareia<\/span><strong class="party-vote-title">Reduz &lt;custos&gt; &amp; amplia o acesso<\/strong><span class="vote-note-reference">PLP 186\/2026 &lt;teste&gt;<\/span>/);
  assert.match(html, /data-vote-id="123-457"><strong class="party-vote-title">PL 2\/2026<\/strong><span class="party-vote-meta">/);
});

test('party votes use vote details and ignore a response after the dialog is replaced', async () => {
  const id = '123-456', index = { votes: [{ id, date: '2025-04-01', description: 'Votação <teste>' }] };
  let finishVote!: () => void;
  const waitVote = new Promise<void>(resolve => { finishVote = resolve; });
  const app = bootAppJs({ senators: false, fetchImpl: async url => {
    if (url.endsWith('/votacoes/index.json')) return { ok: true, json: async () => index };
    if (url.endsWith(`/votacoes/${id}.json`)) {
      await waitVote;
      return { ok: true, json: async () => ({ id, rows: [{ party: 'PT', counts: { Sim: 4, 'Não': 2, 'Abstenção': 1, 'Obstrução': 1, semVoto: 3 } }] }) };
    }
    return { ok: false, json: async () => ({}) };
  } });
  app.clareia.ask('pt');
  assert.match(app.elements['#detail-body'].innerHTML, /Carregando votações…/);
  await flush();
  const first = app.partyVotes();
  app.clareia.ask('partido liberal');
  const second = app.partyVotes();
  finishVote();
  await flush();
  assert.equal(first?.innerHTML, '');
  assert.match(second?.innerHTML ?? '', /Nenhuma votação-chave publicada tem dados deste partido/);
  app.clareia.ask('pt');
  await flush();
  const votes = app.partyVotes();
  assert.match(votes?.innerHTML ?? '', /Votação &lt;teste&gt;/);
  assert.match(votes?.innerHTML ?? '', /4 Sim · 2 Não · 1 Abstenção · 1 Obstrução · 3 sem voto/);
  assert.match(votes?.innerHTML ?? '', /href="\/votacao\/123-456"/);
  assert.equal(app.requests.filter(url => url.endsWith(`/votacoes/${id}.json`)).length, 1);
});

test('hero search opens a full name despite a shared surname and takes the first typo suggestion on Enter', async () => {
  for (const query of ['Nikolas Ferreira', 'nicolas fereira']) {
    const app = bootAppJs({ senators: false, searchName: 'Nikolas Ferreira' });
    app.people[1].name = 'Bruno Ferreira';
    app.people[2].name = 'Nikolas Ferreira Neto';
    const input = app.elements['#query'];
    input.id = 'query';
    input.value = query;
    app.document.activeElement = input;
    if (query === 'Nikolas Ferreira') {
      app.document.dispatchEvent({ type: 'submit', target: { id: 'search-form' }, preventDefault() {} });
    } else {
      app.document.dispatchEvent({ type: 'input', target: input });
      assert.equal(app.elements['#suggestions'].hidden, false);
      assert.match(app.elements['#suggestions'].innerHTML, /id="search-option-0"[^>]*>Nikolas Ferreira/);
      assert.match(app.elements['#suggestions'].innerHTML, /id="search-option-1"[^>]*>Nikolas Ferreira Neto/);
      let handled = false;
      app.document.dispatchEvent({ type: 'keydown', key: 'Enter', target: input, preventDefault() { handled = true; } });
      assert.equal(handled, true);
    }
    await flush();
    assert.equal(app.location.pathname, '/deputado/1-nikolas-ferreira');
    assert.equal(app.dialog.open, true);
    assert.equal(app.clareia.state.answer, null);
  }
});

test('hero search routes attendance terms through the presence link', () => {
  const app = bootAppJs({ attendance: true, senators: false });
  const link = app.elements['.section-dock a[href="/presenca"]'] = { ...app.elements['#query'] };
  let clicks = 0;
  link.click = () => { clicks++; };
  for (const [i, query] of ['quem mais faltou', 'faltou', 'faltas', 'falta', 'presença', 'ausência'].entries()) {
    app.clareia.ask('Quem mais gastou?');
    app.clareia.ask(query);
    assert.equal(clicks, i + 1, query);
    assert.equal(app.clareia.state.answer, null);
    assert.equal(app.elements['#answer-slot'].innerHTML, '');
  }
});

test('section routes keep their URLs and reopen the previous section on Back', async () => {
  const app = bootAppJs({ senators: false, search: '?ano=2024' });
  const visited: string[] = [];
  app.clareia.scrollToSection = id => { visited.push(id); return true; };
  app.clareia.landOnSection = id => { visited.push(id); return true; };
  for (const id of ['rankings', 'presenca']) {
    const route = app.clareia.parseRoute('/' + id);
    assert.deepEqual({ ...route }, { type: 'section', id });
    app.history.pushState(null, '', `/${id}?ano=2024`);
    app.clareia.openRoute(route, { initial: id === 'rankings' });
    assert.equal(app.location.pathname + app.location.search, `/${id}?ano=2024`);
  }
  app.history.back();
  await flush();
  assert.equal(app.location.pathname + app.location.search, '/rankings?ano=2024');
  assert.deepEqual(visited, ['rankings', 'presenca', 'rankings']);
  assert.equal(app.dialog.open, false);
});

test('hero search ranks expenses in the requested category and state', () => {
  const app = bootAppJs({ senators: false });
  const fuel = 'COMBUSTÍVEIS E LUBRIFICANTES.';
  app.categories.push(fuel);
  for (const [i, amount] of [100, 1000, 300].entries()) {
    const p = app.people[i];
    Object.assign(p, { fullExercise: true });
    p.cells.push({ ...p.cells[0], category: fuel, amount });
  }
  app.people[0].name = 'Paulo Souza';
  app.people[1].name = 'Bruno Combustível';
  for (const [query, uf, category, tab, ids] of [
    ['Quem mais gastou com combustível em São Paulo?', 'SP', fuel, 'gastos', '3,1'],
    ['Quem gastou menos com combustivel em sp?', 'SP', fuel, 'menos', '1,3'],
    ['Quem mais gastou em SP?', 'SP', 'Todas', 'gastos', '1,3'],
    ['Quem mais gastou para manter o mandato?', 'Brasil', 'Todas', 'gastos', '1,2,3'],
    ['combustível', 'Brasil', fuel, 'gastos', '2,3,1'],
    ['combustiveis e lubrificantes', 'Brasil', fuel, 'gastos', '2,3,1'],
    ['combustível em São Paulo', 'SP', fuel, 'gastos', '3,1'],
  ]) {
    app.clareia.state.uf = 'Brasil';
    app.clareia.ask(query);
    assert.equal(app.clareia.state.uf, uf, query);
    assert.equal(app.clareia.state.category, category, query);
    assert.equal(app.clareia.state.tab, tab, query);
    assert.equal(app.clareia.state.answer?.type, 'rank', query);
    assert.equal(app.clareia.state.answer.ids?.join(','), ids, query);
  }
});

test('hero search opens an exact party via Enter and keeps the fallback for unknown queries', () => {
  const app = bootAppJs({ senators: false });
  const input = app.elements['#query'];
  input.id = 'query';
  app.document.activeElement = input;
  app.clareia.ask('Quem mais gastou?');
  input.value = 'PT';
  app.document.dispatchEvent({ type: 'input', target: input });
  assert.equal(app.elements['#suggestions'].hidden, false);
  app.document.dispatchEvent({ type: 'keydown', key: 'Enter', target: input, preventDefault() {} });
  assert.equal(app.location.pathname, '/partido/pt');
  for (const query of ['ppp gastos', 'Quem nasceu ontem?']) {
    app.clareia.ask(query);
    assert.equal(app.clareia.state.answer?.type, 'unknown');
    assert.match(app.elements['#answer-slot'].innerHTML, /Não entendi a pergunta\. Tente o nome de um parlamentar, um estado, uma categoria de gasto ou “quem mais faltou”\./);
    assert.doesNotMatch(app.elements['#answer-slot'].innerHTML, /answer-row/);
  }
});

test('hero search still handles the expense and comparison examples', () => {
  const app = bootAppJs({ senators: false });
  for (const [query, type] of [
    ['Ana gastou mais que Bruno?', 'compare'],
    ['Compare Ana Souza e Bruno Lima', 'compare'],
    ['Quem mais gastou?', 'rank'],
    ['Quem mais gastou por mês?', 'rank'],
  ]) {
    app.clareia.ask(query);
    assert.equal(app.clareia.state.answer?.type, type, query);
    assert.equal(app.clareia.state.answer.ids?.join(','), type === 'compare' ? '1,2' : '1,2,3', query);
  }
  assert.equal(app.clareia.state.metric, 'mensal');
});

test('unified search renders names as text and discards late results after dismissal or a new query', async () => {
  for (const dismiss of ['Escape', 'blur', 'submit', 'new query']) {
    let release!: (response: Awaited<ReturnType<AppFetch>>) => void;
    const delayed = new Promise<Awaited<ReturnType<AppFetch>>>(resolve => { release = resolve; });
    const app = bootAppJs({ senators: false, searchName: 'João Silva <img onerror>', fetchImpl: () => delayed });
    const input = app.elements['#query'], list = app.elements['#suggestions'], doc = app.document;
    input.id = 'query';
    doc.activeElement = input;
    input.value = 'Quem mais gastou?';
    doc.dispatchEvent({ type: 'input', target: input });
    assert.equal(list.hidden, true);
    if (dismiss === 'Escape') doc.dispatchEvent({ type: 'keydown', key: 'Escape', target: input });
    if (dismiss === 'blur') {
      doc.activeElement = doc.body;
      doc.dispatchEvent({ type: 'focusout', target: input });
    }
    if (dismiss === 'submit') doc.dispatchEvent({ type: 'submit', target: { id: 'search-form' }, preventDefault() {} });
    if (dismiss === 'new query') {
      input.value = 'joao sil';
      doc.dispatchEvent({ type: 'input', target: input });
    }
    release({ ok: true, json: async () => ({ votes: [{ id: 'late-vote', date: '2025-03-01', description: 'Quem mais gastou?' }] }) });
    await flush();
    assert.equal(list.hidden, dismiss !== 'new query', dismiss);
    assert.doesNotMatch(list.innerHTML, /late-vote|Quem mais gastou\?/);
    if (dismiss === 'new query') {
      assert.match(list.innerHTML, />João Silva &lt;img onerror&gt;<\/div>/);
      assert.doesNotMatch(list.innerHTML, /<img/);
    }
    if (dismiss === 'submit') assert.match(app.elements['#answer-slot'].innerHTML, /João/);
    doc.activeElement = input;
    input.value = 'Quem mais gastou?';
    doc.dispatchEvent({ type: 'focusin', target: input });
    await flush();
    assert.equal(list.hidden, false);
    assert.match(list.innerHTML, /Quem mais gastou\?/);
  }
});

test('unified search keeps other groups available and retries a failed bill index on refocus', async () => {
  let attempts = 0;
  const app = bootAppJs({ senators: false, billsApproved: true, fetchImpl: async url => {
    if (!url.endsWith('/busca-projetos.json')) return { ok: true, json: async () => ({ votes: [] }) };
    if (++attempts === 1) return { ok: false, status: 503, json: async () => null };
    return { ok: true, json: async () => [[77, 'PL', 123, 2025]] };
  } });
  const input = app.elements['#query'], list = app.elements['#suggestions'], doc = app.document;
  assert.equal(attempts, 0);
  input.id = 'query';
  input.value = 'pl';
  doc.activeElement = input;
  doc.dispatchEvent({ type: 'focusin', target: input });
  await flush();
  assert.equal(attempts, 1);
  assert.equal(list.hidden, false);
  assert.match(list.innerHTML, /aria-label="Partidos"/);
  assert.doesNotMatch(list.innerHTML, /aria-label="Projetos"/);
  doc.activeElement = doc.body;
  doc.dispatchEvent({ type: 'focusout', target: input });
  doc.activeElement = input;
  doc.dispatchEvent({ type: 'focusin', target: input });
  await flush();
  assert.equal(attempts, 2);
  assert.match(list.innerHTML, /PL 123\/2025/);
});

test('the Câmara expenses notice appears only before either year is published', async () => {
  const sentence = 'Despesas de 2023 e 2024 em coleta e conferência; entram nas próximas semanas.';
  const paragraph = `<p class="year-collecting">${sentence}</p>`;
  const currentYear = { year: 2025, months: [1], partial: true };
  for (const [house, publishedYear] of [['camara', null], ['senado', null], ['camara', 2023], ['camara', '2024']] as const) {
    const years = publishedYear === null ? [currentYear] : [currentYear, { ...currentYear, year: publishedYear }];
    const { clareia, elements } = bootAppJs({ years, search: `?casa=${house}` });
    const visible = house === 'camara' && publishedYear === null;
    assert.equal(clareia.yearCollectingNote(), visible ? `<span class="year-collecting">${sentence}</span>` : '');
    await clareia.renderPage('metodologia');
    clareia.methodology();
    for (const html of [elements['#main'].innerHTML, elements['#detail-body'].innerHTML]) {
      if (visible) assert.ok(html.includes(`use "Por mês".</p>${paragraph}`));
      else assert.doesNotMatch(html, /year-collecting/);
    }
  }
});

const SAMPLE_INDEX = {
  schema: 'clareia.amendments-index.v1',
  publicationId: 'am-pub-1',
  deputies: [
    { deputyId: 1, years: { '2024': 120000, '2025': 100000 } },
    { deputyId: 3, years: { '2025': 250000 } },
  ],
};

const SAMPLE_DEPUTY_1 = {
  schema: 'clareia.amendments-deputy.v1',
  publicationId: 'am-pub-1',
  deputyId: 1,
  rows: [
    { year: 2024, destination: 'Nacional', rows: 1, committed: 200000, liquidated: 150000, paid: 120000, carriedOver: 30000, carriedCancelled: 4000, carriedPaid: 6000 },
    { year: 2025, destination: 'BA', rows: 1, committed: 50000, liquidated: 40000, paid: 30000, carriedOver: 5000, carriedCancelled: 1000, carriedPaid: 500 },
    { year: 2025, destination: '<b>x</b>', rows: 1, committed: 50000, liquidated: 40000, paid: 30000, carriedOver: 2000, carriedCancelled: 0, carriedPaid: 0 },
    { year: 2025, destination: 'MÚLTIPLO', rows: 2, committed: 100000, liquidated: 80000, paid: 40000, carriedOver: 10000, carriedCancelled: 2000, carriedPaid: 3000 },
  ],
};

test('real/data.js exposes amendmentsUrl and amendmentsIndexUrl next to activityUrl', async () => {
  const responses: Record<string, unknown> = {
    '/manifest.json': { base: 'data/pub1', defaultYear: 2025, years: [{ year: 2025, months: [1], partial: true }] },
    '/data/pub1/index.json': { scope: { year: 2025, months: [1], ids: [1] }, validation: { heldMonths: {} }, people: [{ id: 1, name: 'Ana Souza', photo: null, sourceUrl: '', uf: 'SP', profileFetchedAt: '2025-03-01T00:00:00Z' }], collectedAt: '2025-03-01T00:00:00Z', snapshotId: 'snap1234567890' },
    '/data/pub1/summary.json': { publicationId: 'pub1', minMonths: 1, ceiling: null, coverageId: null, billsId: null, votesId: null, categories: ['TEST'], people: [{ id: 1, cents: 100, categories: [{ category: 'TEST', cents: 100, records: 1 }], party: 'PL', partyNote: null, partyInReview: false, lastConfirmedParty: null, exercisedMonths: 1, noExercise: false, heldMonths: [], exerciseReviewMonths: [], comparable: true, months: [{ month: 1, cents: 100, records: 1, held: false, exercise: 'full', ufStatus: 'single', uf: 'SP' }], bills: null }] },
  };
  let done!: () => void;
  const finished = new Promise<void>(r => { done = r; });
  const win: Record<string, unknown> = {};
  win.window = win;
  vm.runInNewContext(DATA_JS, {
    window: win, ClareiaView, URLSearchParams, location: { search: '', pathname: '/', hash: '' }, setTimeout,
    fetch: async (url: string) => Object.hasOwn(responses, url) ? { ok: true, json: async () => responses[url] } : { ok: false, status: 404, json: async () => ({}) },
    document: {
      getElementById: (id: string) => id === 'main' ? { append() {} } : { innerHTML: '' },
      createElement: () => ({ className: '', innerHTML: '', src: '', onload: null as (() => void) | null, onerror: null as (() => void) | null, setAttribute() {}, remove() {} }),
      body: { prepend() {}, appendChild(el: { src?: string; onload?: (() => void) | null }) { queueMicrotask(() => { el.onload?.(); if (el.src === '/portal.js') done(); }); } },
    },
  });
  await finished;
  const data = win.ClareiaData as { amendmentsUrl: (id: number) => string; amendmentsIndexUrl: () => string };
  assert.equal(data.amendmentsUrl(123), '/data/pub1/emendas/123.json');
  assert.equal(data.amendmentsIndexUrl(), '/data/pub1/emendas/index.json');
});

test('profile loads amendments lazily, renders separate measures, restos a pagar, sorted escaped destinations and method/source lines', async () => {
  let releaseIndex!: () => void;
  const indexPending = new Promise<void>(resolve => { releaseIndex = resolve; });
  const app = bootAppJs({
    fetchImpl: async url => {
      if (url === '/data/pub1/emendas/index.json') {
        await indexPending;
        return { ok: true, json: async () => SAMPLE_INDEX };
      }
      if (url === '/data/pub1/emendas/1.json') return { ok: true, json: async () => SAMPLE_DEPUTY_1 };
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  assert.deepEqual(app.requests, [], 'no amendments request on initial load');

  app.clareia.profile('1');
  assert.equal(app.dialog.open, true, 'dialog opens immediately');
  assert.deepEqual(app.requests, [], 'amendments wait until after the profile header');
  await flush();
  assert.ok(app.amendmentsHtml().includes('Carregando…'), 'shows loading placeholder while fetching');

  releaseIndex();
  await flush();
  const html = app.amendmentsHtml();
  assert.ok(html.indexOf('Emendas de 2025') < html.indexOf('Emendas de 2024'), 'years ordered newest first');
  assert.ok(html.includes('<div class="amendments-year"><h4>Emendas de 2025</h4>'), 'newest year is shown open by default');
  assert.ok(html.includes('<details class="amendments-year amendments-past"><summary class="amendments-past-toggle"><span>Emendas de 2024</span>'), 'past year is collapsed in a foldable details block');
  assert.ok(!html.includes('<details class="amendments-year amendments-past" open'), 'past year starts closed');

  // 2025 separate measures: committed 200000 (R$ 2.000,00), liquidated 160000 (R$ 1.600,00), paid 100000 (R$ 1.000,00)
  assert.match(html, /Empenhado<\/span><strong>R\$\s*2\.000,00<\/strong>/);
  assert.match(html, /Liquidado<\/span><strong>R\$\s*1\.600,00<\/strong>/);
  assert.match(html, /Pago<\/span><strong>R\$\s*1\.000,00<\/strong>/);
  assert.ok(!html.includes('4.600,00'), 'measures are never added together');

  // Restos a pagar line for 2025: 17000 (170,00), 3000 (30,00), 3500 (35,00)
  assert.match(html, /Restos a pagar:<\/strong>\s*Inscritos R\$\s*170,00 · Cancelados R\$\s*30,00 · Pagos R\$\s*35,00/);

  // Destinations sorted by paid descending, ties broken by name, with <b>x</b> escaped
  assert.ok(!html.includes('<b>x</b>'), 'raw HTML destination is escaped');
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'), 'escaped destination rendered literally');
  const posMultiplo = html.indexOf('MÚLTIPLO');
  const posEscaped = html.indexOf('&lt;b&gt;x&lt;/b&gt;');
  const posBa = html.indexOf('>BA<');
  assert.ok(posMultiplo > 0 && posEscaped > posMultiplo && posBa > posEscaped, 'destinations sorted by paid desc then name asc');
  assert.ok(html.includes('Nacional'), '2024 destination preserved verbatim');

  // Method & source wording
  assert.ok(html.includes('acumulados até a data do arquivo, por ano da emenda'));
  assert.ok(html.includes('localidade como a fonte escreve'));
  assert.ok(html.includes('Portal da Transparência (CGU), Emendas parlamentares'));
});

test('Voltar from Abrir registros re-renders the profile with the amendments block filled', async () => {
  const app = bootAppJs({
    fetchImpl: async url => {
      if (url === '/data/pub1/emendas/index.json') return { ok: true, json: async () => SAMPLE_INDEX };
      if (url === '/data/pub1/emendas/1.json') return { ok: true, json: async () => SAMPLE_DEPUTY_1 };
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  app.clareia.profile('1');
  await flush();
  app.clickAction('records', '1');
  await flush();
  assert.equal(app.amendmentsHtml(), '', 'profile is no longer on screen');
  app.clickAction('dialog-back');
  await flush();
  const html = app.amendmentsHtml();
  assert.ok(html.includes('Emendas de 2025'), 'amendments block is filled after Voltar');
  assert.ok(!html.includes('Carregando…'));
});

test('profile for a deputy not in the index shows no-amendments text, no R$ 0, and makes no per-deputy request', async () => {
  const app = bootAppJs({
    fetchImpl: async url => {
      if (url === '/data/pub1/emendas/index.json') return { ok: true, json: async () => SAMPLE_INDEX };
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  app.clareia.profile('2');
  await flush();
  const html = app.amendmentsHtml();
  assert.ok(html.includes('Sem emendas individuais ligadas a este deputado'));
  assert.ok(!html.includes('R$'), 'no R$ value shown for absent deputy');
  assert.deepEqual(app.requests, ['/data/pub1/emendas/index.json'], 'per-deputy file is never requested');
});

test('late amendment reply for a previous deputy is ignored after switching profiles', async () => {
  let releaseFirst!: () => void;
  const gate = new Promise<void>(r => { releaseFirst = r; });
  const app = bootAppJs({
    fetchImpl: async url => {
      if (url === '/data/pub1/emendas/index.json') return { ok: true, json: async () => SAMPLE_INDEX };
      if (url === '/data/pub1/emendas/1.json') { await gate; return { ok: true, json: async () => SAMPLE_DEPUTY_1 }; }
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  app.clareia.profile('1');
  await flush();
  app.clareia.profile('2');
  await flush();
  assert.ok(app.amendmentsHtml().includes('Sem emendas individuais ligadas a este deputado'));

  releaseFirst();
  await flush();
  assert.ok(app.amendmentsHtml().includes('Sem emendas individuais ligadas a este deputado'), 'late reply for deputy 1 ignored');
  assert.ok(!app.amendmentsHtml().includes('MÚLTIPLO'));
});

test('failed index fetch, wrong schema and missing amendmentsIndexUrl show unavailable message with no zero and nothing throws', async () => {
  const UNAVAILABLE = 'Emendas indisponíveis nesta versão. Nenhum número foi estimado.';

  // 1) 404 index fetch (both profile and ranking tab)
  const app404 = bootAppJs({
    fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) }),
  });
  app404.clareia.profile('1');
  await flush();
  assert.ok(app404.amendmentsHtml().includes(UNAVAILABLE));
  assert.ok(!app404.amendmentsHtml().includes('R$'));
  app404.clickTab('emendas');
  await flush();
  assert.ok(app404.elements['#rank-slot'].innerHTML.includes(UNAVAILABLE));
  assert.ok(!app404.elements['#rank-slot'].innerHTML.includes('R$ 0'));

  // 2) Wrong schema (not cached: retry after fix succeeds)
  let serveValid = false;
  const appBadSchema = bootAppJs({
    fetchImpl: async url => {
      if (url === '/data/pub1/emendas/index.json') {
        return { ok: true, json: async () => serveValid ? SAMPLE_INDEX : { schema: 'wrong.v1', deputies: [] } };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  appBadSchema.clickTab('emendas');
  await flush();
  assert.ok(appBadSchema.elements['#rank-slot'].innerHTML.includes(UNAVAILABLE));
  serveValid = true;
  appBadSchema.clareia.profile('1');
  await flush();
  assert.ok(appBadSchema.elements['#rank-slot'].innerHTML.includes('Carla Dias'), 'profile retry refreshes the Emendas ranking behind the dialog');

  // 3) Missing ClareiaData.amendmentsIndexUrl
  const appMissing = bootAppJs({ includeAmendmentsUrls: false });
  appMissing.clareia.profile('1');
  await flush();
  assert.ok(appMissing.amendmentsHtml().includes(UNAVAILABLE));
  appMissing.clickTab('emendas');
  await flush();
  assert.ok(appMissing.elements['#rank-slot'].innerHTML.includes(UNAVAILABLE));
  assert.ok(!appMissing.elements['#rank-slot'].innerHTML.includes('R$ 0'));
});

test('ranking tab ranks by year paid, omits absent deputies, handles empty state, ?aba=emendas, Senado switch, no monthly toggle, evidence and CSV', async () => {
  const fetchImpl: AppFetch = async url => {
    if (url === '/data/pub1/emendas/index.json') return { ok: true, json: async () => SAMPLE_INDEX };
    if (url === '/data/pub1/emendas/3.json') {
      return { ok: true, json: async () => ({ schema: 'clareia.amendments-deputy.v1', publicationId: 'am-pub-1', deputyId: 3, rows: [{ year: 2025, destination: 'SP', rows: 1, committed: 300000, liquidated: 260000, paid: 250000, carriedOver: 0, carriedCancelled: 0, carriedPaid: 0 }] }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const app = bootAppJs({ search: '?aba=emendas', fetchImpl });
  assert.equal(app.clareia.state.tab, 'emendas', '?aba=emendas activates the tab');
  await flush();

  const rankHtml = app.elements['#rank-slot'].innerHTML;
  assert.ok(rankHtml.includes('data-tab="emendas" aria-selected="true"'));
  assert.ok(!rankHtml.includes('class="metric-toggle"'), 'hides Total / Por mês toggle');
  assert.ok(!rankHtml.includes('editorial-follow-up'), 'hides monthly follow-up');
  assert.ok(!rankHtml.includes('ceiling-pill'), 'hides ceiling pill');

  // Order: Carla Dias (250000) before Ana Souza (100000); Bruno Lima (not in index) omitted
  assert.ok(rankHtml.indexOf('Carla Dias') > 0 && rankHtml.indexOf('Ana Souza') > rankHtml.indexOf('Carla Dias'));
  assert.ok(!rankHtml.includes('Bruno Lima'), 'absent deputy is left out of ranking');

  // rankNote explains reviewed individual link and exclusions
  assert.ok(rankHtml.includes('ligação revisada de autoria'));
  assert.ok(rankHtml.includes('bancada, comissão e relator'));

  // Clicking evidence on emendas tab opens deputy profile amendments block, not cota gastos
  app.clickAction('evidence', '3');
  assert.equal(app.elements['#detail-title'].textContent, 'Perfil do representante');
  await flush();
  assert.equal(app.scrolledToAmendments(), true);
  assert.match(app.amendmentsHtml(), /Pago<\/span><strong>R\$\s*2\.500,00<\/strong>/);
  await app.clareia.closeDialog();

  // CSV export: unit reais (valor_reais), view names emendas pagas and year, only ranked deputies
  app.clickAction('csv-ranking');
  assert.equal(app.downloads.length, 1);
  const csv = app.downloads[0].text;
  const lines = csv.replace(/^\uFEFF/, '').split('\r\n');
  assert.equal(lines.length, 3, 'header + 2 ranked deputies only');
  assert.ok(lines[0].includes('"valor_reais"'), 'unit is reais');
  assert.ok(lines[1].includes('emendas individuais pagas (2025)'), 'view names emendas pagas and year');
  assert.ok(lines[1].includes('"Carla Dias"') && lines[1].includes('"2500,00"'));
  assert.ok(lines[2].includes('"Ana Souza"') && lines[2].includes('"1000,00"'));
  assert.ok(!csv.includes('Bruno Lima'));

  // UF filter respected -> RJ has no deputy with amendments -> empty state
  app.clareia.state.uf = 'RJ';
  app.clareia.refresh();
  const emptyHtml = app.elements['#rank-slot'].innerHTML;
  assert.ok(emptyHtml.includes('Nenhum deputado com emendas individuais ligadas para 2025 em RJ'));
  assert.ok(!emptyHtml.includes('bar-row'));
  app.clareia.state.uf = 'Brasil';
  app.clareia.refresh();

  // Switching to Senado resets emendas tab to gastos and hides Emendas tab
  app.clickHouse('senado');
  assert.equal(app.clareia.state.house, 'senado');
  assert.equal(app.clareia.state.tab, 'gastos');
  assert.ok(!app.elements['#rank-slot'].innerHTML.includes('data-tab="emendas"'));

  // Direct load with ?casa=senado&aba=emendas also resets to gastos
  const senadoDirect = bootAppJs({ search: '?casa=senado&aba=emendas', fetchImpl });
  assert.equal(senadoDirect.clareia.state.house, 'senado');
  assert.equal(senadoDirect.clareia.state.tab, 'gastos');
});

test('texts stop saying amendments are uncollected while keeping elections, assets and non-budget uses of emenda', () => {
  assert.ok(!PORTAL_JS.includes('Eleições, patrimônio e emendas ainda não foram coletados'));
  assert.ok(!PORTAL_JS.includes('patrimônio e emendas'));
  assert.ok(PORTAL_JS.includes('Eleições e patrimônio ainda não foram coletados'));
  assert.ok(PORTAL_JS.includes("destaque:'Emenda ou destaque'"));
  assert.ok(!APP_JS.includes('patrimônio e emendas ainda não foram coletados'));
  assert.ok(APP_JS.includes('emenda constitucional'));
  assert.ok(!PAGES_JS.includes('os próximos passos são as despesas completas de 2023 a 2026, as emendas parlamentares'));
});

const FUEL = 'COMBUSTÍVEIS E LUBRIFICANTES.', FLIGHTS = 'PASSAGEM AÉREA - SIGEPA', LODGING = 'HOSPEDAGEM ,EXCETO DO PARLAMENTAR NO DISTRITO FEDERAL.';

function bootQuestions(opts: Parameters<typeof bootAppJs>[0] = {}) {
  const app = bootAppJs({ senators: false, ...opts });
  for (const category of [FUEL, FLIGHTS, LODGING]) {
    app.categories.push(category);
    for (const p of app.people) p.cells.push({ ...p.cells[0], category });
  }
  const opened: string[] = [];
  app.elements['#atlas'] = { ...app.elements['#query'] };
  (app.clareia as { openState?: (uf: string) => void }).openState = uf => { opened.push(uf); };
  return { ...app, opened };
}

test('a question about who represents a state opens that state instead of ranking expenses', () => {
  const app = bootQuestions();
  for (const [query, uf] of [
    ['deputados do RJ', 'RJ'], ['deputados do Rio de Janeiro', 'RJ'], ['deputados de Minas Gerais', 'MG'],
    ['quem são os deputados da Bahia', 'BA'], ['deputados federais SP', 'SP'], ['representantes do Ceará', 'CE'],
    ['bancada do RJ', 'RJ'], ['deputados do Pará', 'PA'], ['deputados do para', 'PA'], ['deputados SE', 'SE'],
    ['deputados do TO', 'TO'], ['deputados do Acre', 'AC'], ['meus deputados em SP', 'SP'], ['deputado do AM', 'AM'],
    ['deputados do RJ 2025', 'RJ'],
  ]) {
    app.clareia.ask('Quem mais gastou?');
    app.opened.length = 0;
    app.clareia.ask(query);
    assert.deepEqual(app.opened, [uf], query);
    assert.equal(app.clareia.state.answer, null, query);
    assert.equal(app.clareia.state.uf, 'Brasil', query);
  }
  for (const query of ['deputado Bahia', 'deputados para mim', 'deputados', 'RJ']) {
    app.opened.length = 0;
    app.clareia.ask(query);
    assert.deepEqual(app.opened, [], query);
  }
  app.clareia.ask('deputados que mais gastaram no RJ');
  assert.deepEqual([app.clareia.state.answer?.type, app.clareia.state.uf, app.opened.length], ['rank', 'RJ', 0]);
});

test('a state asked for before the map is drawn is opened when it is', () => {
  const app = bootQuestions();
  delete app.elements['#atlas'];
  app.clareia.ask('bancada do RJ');
  const clareia = app.clareia as { pendingView?: () => void };
  assert.deepEqual(app.opened, []);
  clareia.pendingView?.();
  assert.deepEqual(app.opened, ['RJ']);
  app.clareia.ask('bancada do RJ');
  app.clareia.ask('Quem mais gastou?');
  assert.equal(clareia.pendingView, null);
});

test('a category asked in a sentence answers like the category alone', () => {
  const app = bootQuestions();
  for (const [query, category, uf, metric = 'total'] of [
    ['gastos com combustível', FUEL, 'Brasil'], ['gasto com passagens', FLIGHTS, 'Brasil'],
    ['quanto gastam com combustivel?', FUEL, 'Brasil'], ['despesas com hospedagem em SP', LODGING, 'SP'],
    ['gastos com passagens aéreas por mês', FLIGHTS, 'Brasil', 'mensal'], ['gastos com combustível no Rio de Janeiro', FUEL, 'RJ'],
  ]) {
    app.clareia.state.uf = 'Brasil';
    app.clareia.ask(query);
    const { answer, category: got, uf: state, metric: m } = app.clareia.state;
    assert.deepEqual([answer?.type, got, state, m], ['rank', category, uf, metric], query);
  }
  app.clareia.ask('gastos com foguetes');
  assert.equal(app.clareia.state.answer?.type, 'unknown');
});

test('asking who is my deputy explains the statewide election and offers the state', () => {
  const app = bootQuestions();
  for (const query of ['quem é meu deputado?', 'qual é o meu deputado', 'meu deputado', 'meus deputados', 'quem me representa', 'quais são os meus representantes']) {
    app.clareia.ask(query);
    const html = app.elements['#answer-slot'].innerHTML;
    assert.match(html, /eleito pelo estado inteiro, não por um distrito/, query);
    assert.match(html, /<select data-state-pick>[\s\S]*<option value="RJ">Rio de Janeiro<\/option>/, query);
    assert.match(html, /href="#atlas"/, query);
  }
  app.document.dispatchEvent({ type: 'change', target: { value: 'RJ', id: '', matches: (s: string) => s === '[data-state-pick]' } });
  assert.deepEqual(app.opened, ['RJ']);
});

test('salary questions get the answer that salário gets', () => {
  const app = bootQuestions();
  app.clareia.ask('salário');
  const expected = app.elements['#answer-slot'].innerHTML;
  assert.match(expected, /A busca não responde a essa pergunta/);
  for (const query of ['quanto ganha um deputado?', 'quanto um deputado federal ganha', 'quanto recebe um deputado', 'quanto ganham os deputados', 'salários dos deputados']) {
    app.clareia.ask(query);
    assert.equal(app.elements['#answer-slot'].innerHTML, expected, query);
  }
});

test('an attendance question with a state filters the presence section by it', () => {
  const app = bootQuestions({ attendance: true });
  let clicks = 0;
  app.elements['.section-dock a[href="/presenca"]'] = { ...app.elements['#query'], click: () => { clicks++; } };
  for (const [query, uf] of [['Quem mais faltou em SP?', 'SP'], ['faltas SP', 'SP'], ['faltas em São Paulo', 'SP'], ['presença dos deputados do Ceará', 'CE']]) {
    app.clareia.state.uf = 'Brasil';
    app.clareia.ask(query);
    assert.equal(app.clareia.state.uf, uf, query);
  }
  app.clareia.state.uf = 'Brasil';
  app.people[0].name = 'Ana Bahia';
  for (const query of ['quem mais faltou', 'faltas da Ana Bahia']) {
    app.clareia.ask(query);
    assert.equal(app.clareia.state.uf, 'Brasil', query);
  }
  assert.equal(clicks, 6);
});

const senatorYear = (year: number, names: string[]) => ({
  schema: 'clareia.senators-year.v1', publicationId: 'pub1234567890', year, collectedAt: '2026-11-26T12:00:00Z', totalCents: 100 * names.length, records: names.length,
  senators: names.map((name, i) => ({
    senatorId: name === 'Flávio Bolsonaro' ? 5894 : 100 + i, year, name, totalCents: 100, unassignedCents: 0, records: 1,
    byType: { Aluguel: 100 }, byMonth: { 1: { Aluguel: 100 } }, suppliers: { Fornecedor: 100 },
    months: [{ month: 1, exercise: 'full', uf: 'RJ', codigoMandato: '1', participation: 'Titular' }],
    ceiling: [], review: { 'empty-type': 0, 'kept-company': 0, withheld: 0, 'possible-duplicate': 0 },
  })),
});
const senatorFetch: AppFetch = async url => ({ ok: true, json: async () => url.endsWith('index.json')
  ? { schema: 'clareia.senators-index.v1', years: [2023, 2024, 2026].map(year => ({ year, file: `${year}.json` })) }
  : senatorYear(Number(/(\d{4})\.json/.exec(url)?.[1] ?? 2023), ['Flávio Bolsonaro', 'Leila Barros']) });

test('a senator name plus Enter opens the most recent year, or the year written', async () => {
  for (const [query, ano, typed] of [
    ['Flavio Bolsonaro', '2026', true], ['Flavio Bolsonaro', '2026', false], ['Flavio Bolsonaro 2024', '2024', true], ['Flavio Bolsonaro 2024', '2024', false],
  ] as const) {
    const app = bootAppJs({ fetchImpl: senatorFetch });
    app.people[1].name = 'Eduardo Bolsonaro';
    const input = app.elements['#query'];
    Object.assign(input, { id: 'query', value: query });
    app.document.activeElement = input;
    if (typed) {
      app.document.dispatchEvent({ type: 'input', target: input });
      await flush();
      app.document.dispatchEvent({ type: 'keydown', key: 'Enter', target: input, preventDefault() {} });
    } else app.clareia.ask(query);
    await flush();
    assert.equal(app.location.pathname + app.location.search, `/senador/5894-flavio-bolsonaro?ano=${ano}`, `${query} ${typed}`);
  }
});

test('a deputy name still opens the deputy and an unknown name still says so', async () => {
  const app = bootAppJs({ fetchImpl: senatorFetch });
  app.clareia.ask('Ana Souza');
  await flush();
  assert.equal(app.location.pathname, '/deputado/1-ana-souza');
  app.clareia.closeDialog();
  await flush();
  app.clareia.ask('Zzz Qqq');
  await flush();
  assert.equal(app.clareia.state.answer?.type, 'unknown');
});

test('a deputy, a state and a party get the same title from the app and from the static page', async () => {
  const { PAGES, UFS } = await import('../src/prerender.ts');
  const app = bootAppJs({ senators: false, attendance: true });
  app.clareia.profile('1');
  assert.equal(app.document.title, PAGES.titles.deputy({ name: 'Ana Souza', party: 'PL', uf: 'SP', presence: true }));
  await app.clareia.closeDialog();
  app.clareia.openRoute(app.clareia.parseRoute('/partido/pl'));
  assert.equal(app.document.title, PAGES.titles.party({ sigla: 'PL', name: 'Partido Liberal', votes: false }));
  assert.equal(PAGES.titles.state('SP', UFS.SP), 'Deputados federais de São Paulo: gastos da cota | Clareia');
});
