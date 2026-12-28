(() => {
  'use strict';
  const D = window.ClareiaData;
  // A small hat on the logo, light snow and a footer tree between 15 Dec and 6 Jan, Brasília time.
  try { const [m, d] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(5).split('-').map(Number); if (m === 12 && d >= 15 || m === 1 && d <= 6) { document.documentElement.classList.add('is-festive'); const snow = () => document.body.insertAdjacentHTML('beforeend', `<div class="snow" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 37 + 5) % 100}%;animation-duration:${12 + i % 6}s;animation-delay:-${(i * 2.3) % 15}s"></i>`).join('')}</div>`); document.readyState === 'loading' ? addEventListener('DOMContentLoaded', snow) : snow(); } } catch {}
  // Wordmark outlines (Arial Black, -1.5px tracking at 30px) so it renders the same without the font.
  const logo = '<svg class="logo-mark" viewBox="0 0 128.83 30" role="img" aria-label="Clareia"><path d="M13.4 20.79 19.07 21.44Q18.6 23.21 17.53 24.5Q16.46 25.8 14.8 26.52Q13.14 27.24 10.58 27.24Q8.1 27.24 6.45 26.77Q4.8 26.31 3.62 25.28Q2.43 24.25 1.76 22.86Q1.08 21.46 1.08 19.16Q1.08 16.76 1.9 15.17Q2.5 13.99 3.54 13.06Q4.58 12.13 5.68 11.68Q7.43 10.96 10.15 10.96Q13.96 10.96 15.96 12.32Q17.96 13.69 18.76 16.31L13.15 17.06Q12.89 16.06 12.19 15.55Q11.5 15.05 10.33 15.05Q8.85 15.05 7.93 16.11Q7.02 17.17 7.02 19.33Q7.02 21.25 7.92 22.24Q8.83 23.24 10.24 23.24Q11.41 23.24 12.21 22.64Q13.01 22.04 13.4 20.79ZM20.52 5.4H26.49V26.87H20.52ZM34.24 16.35 28.54 15.75Q28.86 14.26 29.47 13.4Q30.08 12.54 31.22 11.91Q32.04 11.46 33.47 11.21Q34.91 10.96 36.58 10.96Q39.26 10.96 40.89 11.26Q42.51 11.56 43.6 12.51Q44.36 13.17 44.8 14.38Q45.24 15.59 45.24 16.69V23.56Q45.24 24.66 45.38 25.28Q45.52 25.9 45.98 26.87H40.39Q40.05 26.27 39.95 25.95Q39.85 25.64 39.74 24.97Q38.57 26.09 37.42 26.58Q35.83 27.22 33.74 27.22Q30.96 27.22 29.51 25.93Q28.07 24.64 28.07 22.75Q28.07 20.98 29.11 19.84Q30.15 18.7 32.95 18.14Q36.3 17.47 37.3 17.19Q38.29 16.92 39.41 16.48Q39.41 15.39 38.95 14.95Q38.5 14.51 37.36 14.51Q35.89 14.51 35.16 14.98Q34.59 15.34 34.24 16.35ZM39.41 19.49Q38.18 19.93 36.84 20.26Q35.03 20.75 34.54 21.22Q34.05 21.7 34.05 22.31Q34.05 23.02 34.54 23.46Q35.03 23.91 35.98 23.91Q36.98 23.91 37.83 23.43Q38.69 22.94 39.05 22.25Q39.41 21.55 39.41 20.44ZM47.37 11.31H52.95V13.86Q53.76 12.21 54.61 11.58Q55.47 10.96 56.73 10.96Q58.05 10.96 59.62 11.78L57.77 16.03Q56.72 15.59 56.1 15.59Q54.93 15.59 54.28 16.56Q53.36 17.92 53.36 21.66V26.87H47.37ZM76.4 20.57H64.44Q64.61 22.01 65.22 22.71Q66.08 23.72 67.48 23.72Q68.36 23.72 69.15 23.28Q69.63 23 70.19 22.3L76.06 22.84Q74.71 25.19 72.81 26.2Q70.9 27.22 67.34 27.22Q64.25 27.22 62.48 26.35Q60.71 25.48 59.54 23.58Q58.38 21.68 58.38 19.12Q58.38 15.47 60.72 13.22Q63.05 10.96 67.17 10.96Q70.51 10.96 72.44 11.97Q74.38 12.98 75.39 14.9Q76.4 16.82 76.4 19.9ZM70.33 17.71Q70.16 15.99 69.4 15.24Q68.65 14.49 67.42 14.49Q66 14.49 65.15 15.62Q64.61 16.32 64.46 17.71ZM77.86 5.4H83.82V9.45H77.86ZM77.86 11.31H83.82V26.87H77.86ZM91.56 16.35 85.86 15.75Q86.19 14.26 86.79 13.4Q87.4 12.54 88.54 11.91Q89.36 11.46 90.8 11.21Q92.24 10.96 93.91 10.96Q96.59 10.96 98.21 11.26Q99.84 11.56 100.92 12.51Q101.68 13.17 102.12 14.38Q102.56 15.59 102.56 16.69V23.56Q102.56 24.66 102.7 25.28Q102.84 25.9 103.31 26.87H97.71Q97.38 26.27 97.27 25.95Q97.17 25.64 97.07 24.97Q95.9 26.09 94.74 26.58Q93.16 27.22 91.06 27.22Q88.28 27.22 86.84 25.93Q85.39 24.64 85.39 22.75Q85.39 20.98 86.43 19.84Q87.47 18.7 90.27 18.14Q93.63 17.47 94.62 17.19Q95.62 16.92 96.73 16.48Q96.73 15.39 96.28 14.95Q95.82 14.51 94.68 14.51Q93.22 14.51 92.48 14.98Q91.91 15.34 91.56 16.35ZM96.73 19.49Q95.5 19.93 94.17 20.26Q92.35 20.75 91.87 21.22Q91.37 21.7 91.37 22.31Q91.37 23.02 91.86 23.46Q92.35 23.91 93.3 23.91Q94.3 23.91 95.16 23.43Q96.01 22.94 96.37 22.25Q96.73 21.55 96.73 20.44Z"/><path class="brand-rays" d="M108.83 8 111.83 3M113.83 13l8-3M114.83 19l9 2M109.83 23l4 5"/><g class="festive-hat" aria-hidden="true"><path d="M2.6 11.2Q6 3.6 13.2 2.4Q18.6 1.9 21.6 5.2Q17.4 4.6 15.6 6.4Q15.4 9 16.2 11.2Z" fill="#d9363e"/><rect x="1.2" y="10.2" width="16.4" height="2.8" rx="1.4" fill="#fffdf7" stroke="#d8d3ca" stroke-width=".4"/><circle cx="21.8" cy="5.6" r="1.9" fill="#fffdf7" stroke="#d8d3ca" stroke-width=".4"/></g></svg>';
  const { categories, monthNames, index, base, label } = D;
  const UF = {
    AC: ['Acre',2,2], RO:['Rondônia',4,2], AM:['Amazonas',3,1], RR:['Roraima',4,0], PA:['Pará',5,1], AP:['Amapá',6,0],
    MT:['Mato Grosso',3,3], TO:['Tocantins',6,2], MA:['Maranhão',7,1], PI:['Piauí',8,2], CE:['Ceará',9,1], RN:['Rio Grande do Norte',11,1],
    PB:['Paraíba',12,2], PE:['Pernambuco',10,2], AL:['Alagoas',11,3], SE:['Sergipe',9,3], BA:['Bahia',7,3], GO:['Goiás',5,3], DF:['Distrito Federal',6,4],
    MS:['Mato Grosso do Sul',4,4], MG:['Minas Gerais',8,4], ES:['Espírito Santo',10,4], SP:['São Paulo',7,5], RJ:['Rio de Janeiro',9,5],
    PR:['Paraná',5,5], SC:['Santa Catarina',6,6], RS:['Rio Grande do Sul',5,7]
  };
  const PARTIES = {
    PL: { slug: 'pl', name: 'Partido Liberal' },
    PT: { slug: 'pt', name: 'Partido dos Trabalhadores' },
    'UNIÃO': { slug: 'uniao', name: 'União Brasil' },
    PP: { slug: 'pp', name: 'Progressistas' },
    REPUBLICANOS: { slug: 'republicanos', name: 'Republicanos' },
    PSD: { slug: 'psd', name: 'Partido Social Democrático' },
    MDB: { slug: 'mdb', name: 'Movimento Democrático Brasileiro' },
    PODE: { slug: 'pode', name: 'Podemos' },
    PDT: { slug: 'pdt', name: 'Partido Democrático Trabalhista' },
    PSB: { slug: 'psb', name: 'Partido Socialista Brasileiro' },
    PSOL: { slug: 'psol', name: 'Partido Socialismo e Liberdade' },
    PSDB: { slug: 'psdb', name: 'Partido da Social Democracia Brasileira' },
    PCdoB: { slug: 'pcdob', name: 'Partido Comunista do Brasil' },
    AVANTE: { slug: 'avante', name: 'Avante' },
    PRD: { slug: 'prd', name: 'Partido Renovação Democrática' },
    PV: { slug: 'pv', name: 'Partido Verde' },
    SOLIDARIEDADE: { slug: 'solidariedade', name: 'Solidariedade' },
    NOVO: { slug: 'novo', name: 'Partido Novo' },
    REDE: { slug: 'rede', name: 'Rede Sustentabilidade' },
    CIDADANIA: { slug: 'cidadania', name: 'Cidadania' }
  };
  const partyEntries = Object.entries(PARTIES);
  const partyPath = slug => `/partido/${slug}`;
  const model = 'editorial';
  const BAR_STEP = 10;
  const initial = new URLSearchParams(location.search);
  const otherYears = () => D.years.map(y => String(y.year)).filter(y => y !== D.year);
  const yearQuery = () => D.year === D.defaultYear ? '' : `?ano=${D.year}`;
  const withYear = path => path + yearQuery();
  const ids = D.dataset().map(p => p.id);
  const totalOf = p => p.cells.reduce((n, r) => n + r.amount, 0);
  // A month held for review is missing, not zero: a partial total never enters a ranking or a comparison.
  // Rankings and comparisons need at least six months of exercise (or the whole period when it is shorter).
  const MIN_MONTHS = D.minMonths;
  const fewMonths = p => p.exercisedMonths < MIN_MONTHS;
  const comparable = p => p.comparable;
  // Each total is computed once per sort: summing inside the comparator repeats it thousands of times with hundreds of deputies.
  const { sortedBy, titles } = window.ClareiaPages;
  const deputyTitle = p => titles.deputy({ name: p.name, party: p.party, partyInReview: p.partyInReview, uf: p.uf, noExercise: p.noExercise, presence: Boolean(D.attendanceVersion) });
  // The published totals never change after load, so the order is computed once.
  let totalOrder = null;
  const byTotal = () => [...(totalOrder ??= sortedBy(D.dataset().filter(comparable).length >= 2 ? D.dataset().filter(comparable) : [...D.dataset()], totalOf))];
  // Only the parameters present and valid in the URL; a question applies what its words imply for the rest.
  const fromURL = {};
  if (categories.includes(initial.get('categoria')) || initial.get('categoria') === 'Todas') fromURL.category = initial.get('categoria');
  if (['total', 'mensal'].includes(initial.get('metrica'))) fromURL.metric = initial.get('metrica');
  if (['gastos', 'menos', 'projetos', 'emendas'].includes(initial.get('aba'))) fromURL.tab = initial.get('aba');
  const urlUf = initial.get('uf');
  if (urlUf && D.dataset().some(p => !p.noExercise && p.uf === urlUf)) fromURL.uf = urlUf;
  const isSenatorPath = /^\/senador(?:\/|$)/.test(location.pathname);
  const initialHouse = D.senators && (initial.get('casa') === 'senado' || isSenatorPath) ? 'senado' : 'camara';
  const state = {
    house: initialHouse, senatorFeatured: null,
    year: D.year, uf: fromURL.uf ?? 'Brasil',
    category: fromURL.category ?? 'Todas',
    metric: fromURL.metric ?? 'total',
    tab: initialHouse === 'senado' && (fromURL.tab === 'projetos' || fromURL.tab === 'emendas') ? 'gastos' : (fromURL.tab ?? 'gastos'), barLimit: BAR_STEP, senatorCeilingLimit: BAR_STEP, attendanceLimit: BAR_STEP,
    query: initial.get('q') || '', featured: ids.includes(initial.get('destaque')) && comparable(D.dataset().find(p => p.id === initial.get('destaque'))) ? initial.get('destaque') : byTotal()[0]?.id, answer: null, hiddenSeries: new Set(), popover: null
  };
  let dialogTrigger = null, toastTimer, listOrigin = null;
  const $ = selector => document.querySelector(selector);
  const safeUrl = value => /^https:\/\//i.test(String(value ?? '')) ? value : '';
  const safeImage = value => /^https:\/\//i.test(String(value ?? '')) || /^(?![a-z][a-z0-9+.-]*:|\/\/)[^\s]+$/i.test(String(value ?? '')) ? value : '';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const norm = value => value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // Amounts are integer cents from the published version; every exact value shows its cents.
  const currencyFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const compactFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const numberFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const shareFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const money = cents => cents === null ? 'Não informado' : currencyFormat.format(cents / 100).replace(/^-/, '−');
  // The unit is chosen from the rounded value, so 999,96 mil is shown as 1 milhão and 1,996 milhão as 2 milhões.
  const compact = cents => { const abs = Math.abs(cents), millions = Math.round(abs / 1000000) / 100; return abs >= 99995000 ? `${cents < 0 ? '−' : ''}R$\u00a0${compactFormat.format(millions)} ${millions < 2 ? 'milhão' : 'milhões'}` : compactThousands(cents); };
  const compactThousands = cents => Math.abs(cents) >= 100000 ? `${cents < 0 ? '−' : ''}R$\u00a0${numberFormat.format(Math.abs(cents) / 100000)} mil` : money(Math.round(cents));
  const number = value => numberFormat.format(value);
  // Positive categories are the only ones drawn as slices, so they are the base of every percentage on the page.
  const shareBase = groups => groups.reduce((n, g) => n + Math.max(0, g.value), 0);
  const share = (value, base) => `${shareFormat.format(base > 0 ? value / base * 100 : 0)}%`;
  const sum = rows => rows.reduce((total, row) => total + row.amount, 0);
  const count = cells => cells.reduce((n, cell) => n + cell.count, 0);
  // A percentage needs a positive base; with a zero or negative base only the difference is meaningful. Direction always comes from a > b.
  const compareValues = (a, b) => ({ equal: a === b, more: a > b, diff: Math.abs(a - b), percent: b > 0 && a >= 0 ? Math.abs(a - b) / b * 100 : null });
  const all = () => D.dataset();
  const person = id => all().find(p => p.id === id);
  const first = p => p.name.split(' ')[0];
  const inCategory = r => state.category === 'Todas' || r.category === state.category;
  const cells = p => p.cells.filter(inCategory);
  const span = () => { const c = D.coverage; return `${monthNames[c[0]]}–${monthNames[c.at(-1)]} ${state.year}`; };
  const cutoff = () => ClareiaView.cutoffLine(D.index.scope.months, D.index.scope.year, D.index.collectedAt);
  const pending = 'Ainda não coletado';
  const billsPeriod = () => { const y = D.billsYears; return y.length > 1 && y.every((v, i) => i === 0 || v === y[i - 1] + 1) ? `${y[0]}–${y.at(-1)}` : y.join(', '); };
  const approvedText = p => `${number(p.approved)} ${p.approved === 1 ? 'projeto' : 'projetos'}`;
  const inUF = p => state.uf === 'Brasil' || p.uf === state.uf;
  // A deputy whose bills were not collected has approved === null and never enters this ranking, so it can never read as zero.
  const projectRanking = () => sortedBy(all().filter(p => p.approved !== null && inUF(p)), p => p.approved);
  const exclusionNote = p => p.heldMonths?.length ? partialNote(p) : p.exerciseReviewMonths?.length ? reviewNote(p) : fewMonths(p) ? `Exerceu o mandato em ${p.exercisedMonths} de ${D.coverage.length} meses do recorte. Rankings e comparações incluem quem exerceu pelo menos ${MIN_MONTHS} meses.` : '';
  const reviewNote = p => `Exercício em revisão: ${p.exerciseReviewMonths.length === 1 ? `${months[p.exerciseReviewMonths[0]].toLowerCase()} de ${state.year}` : `${p.exerciseReviewMonths.length} meses do recorte`}, as fontes oficiais divergem sobre o mandato. Não entra em rankings nem comparações.`;
  const partialNote = p => `Total parcial: ${p.heldMonths.length === 1 ? `${months[p.heldMonths[0]].toLowerCase()} de ${state.year} está em revisão` : `${p.heldMonths.length} meses em revisão`} e fora da soma. Não entra em rankings nem comparações.`;
  // Party comes from the approved monthly coverage; partyNote marks one taken from the legislature's events, partyBefore earlier parties in the year.
  const partyLabel = (party, note) => party && note ? `${party} (${note})` : party || '';
  const context = p => [p.uf, p.ufNote, partyLabel(p.party, p.partyInReview ? null : p.partyNote)].filter(Boolean).join(' · ') || 'Deputado(a) federal';
  const cardContext = p => p.partyInReview ? [p.uf, p.ufNote, p.lastConfirmedParty && `${p.lastConfirmedParty} (último confirmado)`].filter(Boolean).join(' · ') || 'Deputado(a) federal' : context(p);
  // The label shows only the current party; a click opens the earlier one and the source.
  let partyDetailSeq = 0;
  const partyDetailText = (party, before, source, sourceDate) => [before && `Era ${before.replace(/^antes /, '').replace(/, até /g, ' até ')}. Agora ${party}.`, source === 'camara-cadastro' && sourceDate && `Conforme cadastro da Câmara em ${sourceDate.split('-').reverse().join('/')}.`].filter(Boolean).join(' ');
  const partyToggle = (label, detail) => {
    if (!label || !detail) return escape(label);
    const id = `party-detail-${++partyDetailSeq}`;
    return `<button type="button" class="party-detail-toggle" data-action="toggle-party" aria-expanded="false" aria-controls="${id}">${escape(label)}</button><span class="party-detail-text" id="${id}" hidden> ${escape(detail)}</span>`;
  };
  const contextHtml = (p, card) => {
    if (card && p.partyInReview) return escape(cardContext(p));
    const party = partyToggle(partyLabel(p.party, p.partyInReview ? null : p.partyNote), p.partyInReview ? '' : partyDetailText(p.party, p.partyNote ? null : p.partyBefore, p.partySource, p.partySourceDate));
    return [p.uf, p.ufNote].filter(Boolean).map(escape).concat(party ? [party] : []).join(' · ') || 'Deputado(a) federal';
  };
  function value(p, kind = state.tab) {
    if (kind === 'projetos') return null;
    if (kind === 'emendas') return amendmentPaid(p);
    const result = sum(cells(p));
    return state.metric === 'mensal' ? result / p.months : result;
  }
  const formatted = (p, kind = state.tab) => kind === 'projetos' ? (p.approved === null ? pending : approvedText(p)) : compact(value(p, kind));
  // The answer ranks expenses even when the Projetos tab is open, where value() has nothing to sort by.
  // The share of the ceiling is over the whole period and counts every category, so the pill hides when a category is filtered.
  const usable = p => p.use.status === 'ok';
  const pctText = p => (p.use.tenths / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  const ceilingPill = (p, projects) => {
    if (projects || (!D.ceiling && !D.ceilingPending) || state.category !== 'Todas') return '';
    if (!D.ceiling) return `<span class="ceiling-pill is-muted">limite de ${state.year} em conferência</span>`;
    if (!usable(p)) return `<span class="ceiling-pill is-muted" title="${p.use.missing?.length ? 'O exercício ou a UF de algum mês não foi confirmado' : 'Nenhum mês completo de exercício entrou na conta'}">% não confirmado</span>`;
    const note = D.ceiling.note;
    if (!note) return `<button class="ceiling-pill" data-action="evidence" data-id="${p.id}" data-kind="teto" aria-label="${escape(p.name)}: ${pctText(p)} do teto da cota usado. Ver o cálculo">${pctText(p)} do teto</button>`;
    return `<button class="ceiling-pill" data-action="evidence" data-id="${p.id}" data-kind="teto" title="${escape(note)}" aria-label="${escape(p.name)}: ${pctText(p)} do teto da cota usado (${escape(note)}). Ver o cálculo">${pctText(p)} do teto*</button><small class="ceiling-note">* ${escape(note)}</small>`;
  };
  const inScope = () => all().filter(p => comparable(p) && inUF(p));
  function ranking(kind = state.tab) {
    const pool = state.tab === 'menos' ? inScope().filter(p => p.fullExercise) : inScope();
    return sortedBy(pool, p => state.tab === 'menos' ? -value(p, kind) : value(p, kind));
  }
  function featureTop() {
    const list = state.tab === 'gastos' || state.tab === 'menos' ? ranking('gastos') : byTotal();
    return (list.length ? list : byTotal()).slice(0, 3);
  }
  if (!initial.get('destaque')) state.featured = featureTop()[0]?.id ?? state.featured;
  else if (state.tab === 'menos') {
    const eligible = ranking('gastos');
    if (eligible.length && !eligible.some(p => p.id === state.featured)) state.featured = eligible[0].id;
  }
  const icon = name => {
    const paths = {
      search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
      arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
      external: '<path d="M8 5h11v11M19 5 5 19"/>',
      share: '<path d="M12 16V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
      person: '<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20v-1.1a4.9 4.9 0 0 1 4.9-4.9h3.2a4.9 4.9 0 0 1 4.9 4.9V20"/>',
      check: '<path d="m5 12 4 4L19 6"/>',
      cross: '<path d="m6 6 12 12M6 18 18 6"/>',
      table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
      database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v13c0 4 16 4 16 0V5M4 11c0 4 16 4 16 0"/>',
      Instagram: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.4"/><path d="M16.6 7.4v.01"/>',
      Facebook: '<path d="M7 10v4h3v7h4v-7h3l1-4h-4V8a1 1 0 0 1 1-1h3V3h-3a5 5 0 0 0-5 5v2H7"/>',
      X: '<path d="m4 4 11.7 16H20L8.3 4zM4 20l6.8-6.8m2.4-2.4L20 4"/>',
      YouTube: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
      TikTok: '<path d="M21 7.9v4a10 10 0 0 1-5-1.9v4.5a6.5 6.5 0 1 1-8-6.3v4.3a2.5 2.5 0 1 0 4 2V3h4.1A6 6 0 0 0 21 7.9z"/>',
      Threads: '<path d="M19 7.5C17.7 4.5 15.3 3 12 3c-5 0-8 2.5-8 9s3.5 9 8 9 7-3 7-5-1-5-7-5c-2.5 0-3 1.3-3 2.5 0 1.5 1 2.5 2.5 2.5 2.5 0 3.5-1.5 3.5-5s-2-4-3-4-1.8.3-2.5 1"/>',
      LinkedIn: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 11v5m0-8v.01M12 16v-5m4 5v-3a2 2 0 1 0-4 0"/>',
      Flickr: '<circle cx="7" cy="12" r="3"/><circle cx="17" cy="12" r="3"/>'
    };
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.arrow}</svg>`;
  };
  const initialsOf = name => name.split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2);
  function photo(p, fallback = false, size = 'sm') {
    if (!safeImage(p.photo)) return `<span class="initials" aria-label="${escape(p.name)}, sem retrato">${escape(initialsOf(p.name))}</span>`;
    const wrap = `<span class="photo"${fallback ? ` data-fallback-name="${escape(p.name)}"` : ''}>`;
    const img = `<img src="${escape(p.photo)}" alt="Retrato oficial de ${escape(p.name)}"`;
    if (/^\/(?:data\/[^/]+|senadores)\/portraits\/\d+\.jpg$/.test(p.photo)) {
      const dimensions = size === 'lg' ? 'width="640" height="853"' : 'width="240" height="320"';
      return `${wrap}<picture><source type="image/webp" srcset="${escape(p.photo.slice(0, -4))}-${size}.webp">${img} ${dimensions} loading="lazy"></picture></span>`;
    }
    return `${wrap}${img} loading="lazy"></span>`;
  }
  const avatar = (p, fallback = false, size) => `<span class="avatar">${photo(p, fallback, size)}</span>`;
  function setPath(path, title) {
    const url = new URL(location.href);
    if (url.pathname !== path) { url.pathname = path; writeHistory('replaceState', history.state, url); }
    if (title) document.title = pageTitle.value = title;
    if (path === '/') atHome();
  }
  const homeQuery = () => {
    const p = new URLSearchParams();
    if (D.year !== D.defaultYear) p.set('ano', D.year);
    if (state.house === 'senado') p.set('casa', 'senado');
    const q = p.toString();
    return q ? '?' + q : '';
  };
  function syncURL() {
    if (parseRoute(location.pathname)?.type === 'senador') return;
    const url = new URL(location.href);
    url.search = '';
    if (D.year !== D.defaultYear) url.searchParams.set('ano', D.year);
    if (state.house === 'senado') {
      url.searchParams.set('casa', 'senado');
      if (state.metric !== 'total') url.searchParams.set('metrica', state.metric);
      if (state.tab === 'menos') url.searchParams.set('aba', state.tab);
    } else {
      // On load an absent parameter means "let the question decide", so a link with a question spells out every choice, defaults included.
      const explicit = Boolean(state.query);
      Object.entries({ categoria: explicit || state.category !== 'Todas' ? state.category : '', metrica: explicit || state.metric !== 'total' ? state.metric : '', aba: explicit || state.tab !== 'gastos' ? state.tab : '', uf: state.uf === 'Brasil' ? '' : state.uf, destaque: state.featured, q: state.query }).forEach(([key, val]) => { if (val) url.searchParams.set(key, val); });
    }
    try { history.replaceState(null, '', url); } catch { /* file previews may restrict history */ }
  }
  // A shared first name would match several people, so the example adds the last name.
  const callName = p => p.name.includes(' ') && all().some(o => o !== p && o.name.split(' ').some(w => norm(w) === norm(first(p)))) ? `${first(p)} ${p.name.split(' ').at(-1)}` : first(p);
  const examples = () => { const [a, b] = byTotal(); return [`${callName(a)} gastou mais que ${callName(b)}?`, 'Quem mais gastou por mês?', 'Quem mais gastou com passagens?', 'Quem gastou menos?']; };
  function searchForm() {
    return `<div class="search-wrap"><form class="search-form" id="search-form" role="search" autocomplete="off">
      <label class="sr-only" for="query">Pergunte sobre os dados</label>
      <input id="query" name="q" value="${escape(state.query)}" placeholder="O que você quer investigar?" maxlength="300" role="combobox" aria-autocomplete="list" aria-controls="suggestions" aria-expanded="false">
      <button class="search-submit" type="submit" aria-label="Investigar pergunta">${icon('arrow')}</button>
      </form><div id="suggestions" class="suggestions" role="listbox" aria-label="Sugestões de busca" hidden></div><div id="search-examples" class="suggestions" hidden><p>Experimente estas perguntas</p>${examples().map(q => `<button type="button" data-question="${escape(q)}">${escape(q)} ${icon('arrow')}</button>`).join('')}</div></div>`;
  }
  function header() {
    return `<header class="site-header"><a class="logo" href="/" aria-label="Clareia, início">${logo}</a>
      <button class="header-search" data-action="focus-search" aria-label="Ir para a busca">${icon('search')}</button></header>`;
  }
  function metricToggle() {
    return `<div class="metric-toggle" role="group" aria-label="Forma de comparar"><button data-metric="total" aria-pressed="${state.metric === 'total'}">Total</button><button data-metric="mensal" aria-pressed="${state.metric === 'mensal'}">Por mês</button></div>`;
  }
  function houseSwitch() {
    if (!D.senators) return '';
    return `<div class="house-switch" role="group" aria-label="Casa legislativa"><button type="button" data-house="camara" aria-pressed="${state.house === 'camara'}">Câmara</button><button type="button" data-house="senado" aria-pressed="${state.house === 'senado'}">Senado</button></div>`;
  }
  function tabs() {
    const items = state.house === 'senado'
      ? [['gastos', 'Mais gastos'], ['menos', 'Menos gastos']]
      : [['gastos', 'Mais gastos'], ['menos', 'Menos gastos'], ['projetos', 'Projetos'], ['emendas', 'Emendas']];
    const list = `<div class="tabs" role="tablist" aria-label="Indicador">${items.map(([key, label]) => `<button role="tab" data-tab="${key}" aria-selected="${state.tab === key}" tabindex="${state.tab === key ? 0 : -1}">${label}</button>`).join('')}</div>`;
    return D.senators ? `<div class="rank-head">${list}${houseSwitch()}</div>` : list;
  }
  const monthsWord = n => n === 1 ? 'mês' : 'meses';
  function caption(p) {
    return `${state.metric === 'mensal' ? 'Média mensal' : 'Cota parlamentar'} · ${span()} · ${p.months} ${p.months === 1 ? 'mês' : 'meses'} no recorte`;
  }
  function cards() {
    if (state.tab === 'emendas') {
      if (typeof D.amendmentsIndexUrl !== 'function' || amendmentsState.status === 'error') {
        return `<div class="empty-state" role="alert"><b>${AMENDMENTS_UNAVAILABLE}</b><p>Os dados de emendas não puderam ser carregados agora.</p><button class="outline-button" data-tab="gastos">Ver gastos</button></div>`;
      }
      if (amendmentsState.status !== 'ready') return '<div class="empty-state" role="status"><b>Carregando emendas…</b></div>';
      const ranked = amendmentRanking();
      if (!ranked.length) return `<div class="empty-state"><b>Nenhum deputado com emendas individuais ligadas para ${escape(state.year)}${state.uf === 'Brasil' ? '' : ` em ${escape(state.uf)}`}.</b><p>Deputados sem emendas individuais ligadas neste ano não aparecem com zero.</p><button class="outline-button" data-tab="gastos">Ver gastos</button></div>`;
      return ranked.slice(0, 3).map((p, i) => `<article class="rank-card editorial-card" data-person="${p.id}">
      <button class="portrait-button" data-action="profile" data-id="${p.id}" aria-label="Abrir perfil de ${escape(p.name)}">${photo(p)}<span class="rank-number">0${i + 1}</span></button>
      <div class="card-info"><h3 class="person-name">${escape(p.name)}</h3><p class="editorial-person-context">${contextHtml(p, true)}</p><button class="value-button" data-action="evidence" data-id="${p.id}" aria-label="${escape(p.name)}: ${money(amendmentPaid(p))}. Como chegamos nisso?">${compact(amendmentPaid(p))}</button>
      <p class="card-caption">Emendas individuais pagas · ano ${escape(state.year)}</p><div class="card-proofs"><button class="editorial-proof" data-action="evidence" data-id="${p.id}">Como chegamos nisso? →</button></div></div></article>`).join('');
    }
    const projects = state.tab === 'projetos' && window.ClareiaData.billsApproved;
    if (projects && !projectRanking().length) return `<div class="empty-state"><b>Nenhum deputado com proposições coletadas neste recorte.</b><p>Quem não teve as proposições coletadas não aparece com zero projetos aprovados.</p><button class="outline-button" data-tab="gastos">Ver gastos</button></div>`;
    if (state.tab === 'projetos' && !projects) return `<div class="empty-state"><b>Projetos de lei ainda não foram coletados.</b><p>A próxima etapa inclui PL, PLP e PEC da Câmara, separando autoria principal de coautoria. Nenhum número é mostrado antes da conferência.</p><button class="outline-button" data-tab="gastos">Ver gastos</button></div>`;
    const ranked = projects ? projectRanking() : ranking();
    if (state.tab === 'menos' && !ranked.length) return '<div class="empty-state"><b>Nenhum deputado com exercício completo e confirmado neste recorte.</b></div>';
    return ranked.slice(0, 3).map((p, i) => `<article class="rank-card editorial-card" data-person="${p.id}">
      <button class="portrait-button" data-action="profile" data-id="${p.id}" aria-label="Abrir perfil de ${escape(p.name)}">${photo(p)}<span class="rank-number">0${i + 1}</span></button>
      <div class="card-info"><h3 class="person-name">${escape(p.name)}</h3><p class="editorial-person-context">${contextHtml(p, true)}</p><button class="value-button" data-action="evidence" data-id="${p.id}" aria-label="${escape(p.name)}: ${projects ? approvedText(p) : money(value(p))}. Como chegamos nisso?">${formatted(p)}</button>
      <p class="card-caption">${projects ? `Projetos aprovados · ${billsPeriod()}` : caption(p)}</p><div class="card-proofs"><button class="editorial-proof" data-action="evidence" data-id="${p.id}">Como chegamos nisso? →</button>${ceilingPill(p, projects)}</div></div></article>`).join('');
  }
  function rankNote() {
    if (state.tab === 'emendas') {
      const scope = all().filter(inUF).length, included = amendmentRanking().length;
      const counts = amendmentsState.status === 'ready'
        ? ` Inclui ${included} de ${scope} deputados${state.uf === 'Brasil' ? '' : ` de ${escape(state.uf)}`} com emendas individuais em ${escape(state.year)}; quem não tem registro ligado neste ano fica fora e não aparece com zero.`
        : '';
      return `Emendas individuais pagas (ano da emenda ${escape(state.year)}): entram apenas emendas individuais com ligação revisada de autoria; emendas de bancada, comissão e relator ficam de fora. Os valores são acumulados até a data do arquivo do Portal da Transparência (CGU), não pagamento dentro do ano.${counts} <button class="text-button" data-action="methodology">Fontes e metodologia →</button>`;
    }
    if (state.tab === 'projetos' && window.ClareiaData.billsApproved) {
      const scope = all().filter(inUF).length, included = projectRanking().length, excluded = scope - included;
      return `Projetos aprovados: PL, PLP e PEC apresentados em ${billsPeriod()} em que o deputado é proponente (autor), não apenas signatário, e que viraram norma jurídica: lei ordinária, lei complementar ou emenda constitucional, com a norma identificada no despacho oficial da Câmara. Só conta a autoria; a coautoria fica de fora. Projetos apresentados não equivalem a leis aprovadas. Inclui ${included} de ${scope} deputados${state.uf === 'Brasil' ? '' : ` de ${escape(state.uf)}`}${excluded ? `; ${excluded} ficam fora porque as proposições deles não foram coletadas, e não aparecem com zero` : ', todos com proposições coletadas'}. Projetos cuja norma não pôde ser confirmada no despacho ou que estão retidos para revisão não entram na contagem. <button class="text-button" data-action="methodology">Fontes e metodologia →</button>`;
    }
    return state.tab === 'projetos' ? 'Projetos apresentados não equivalem a leis aprovadas.' : `Inclui quem exerceu o mandato em pelo menos ${MIN_MONTHS} meses do recorte, sem meses em revisão: ${inScope().length} de ${all().filter(p => state.uf === 'Brasil' || p.uf === state.uf).length} deputados${state.uf === 'Brasil' ? '' : ` de ${escape(state.uf)}`}. Cota parlamentar é a verba mensal para despesas do mandato, como passagens, combustível e divulgação. Gasto maior não significa irregularidade.`;
  }
  // Long lists grow in steps; only the visible rows are drawn.
  const listMore = (total, limit, step, kind, noun) => total <= step ? '' : `<div class="list-more"><p class="list-count">Mostrando ${Math.min(limit, total)} de ${total} ${noun}</p>${total > limit ? `<button class="outline-button" data-action="${kind}-more">Mostrar mais ${Math.min(step, total - limit)}</button>` : ''}${limit > step ? `<button class="outline-button" data-action="${kind}-less">Mostrar menos</button>` : ''}</div>`;
  function barSection() {
    if (state.house === 'senado') return senatorBarSection();
    const projects = state.tab === 'projetos', amendments = state.tab === 'emendas';
    if (projects && (!window.ClareiaData.billsApproved || !projectRanking().length)) return '';
    if (amendments && (amendmentsState.status !== 'ready' || !amendmentRanking().length)) return '';
    const ranked = projects ? projectRanking() : amendments ? amendmentRanking() : ranking();
    if (state.tab === 'menos' && !ranked.length) return '';
    const standings = !projects && !amendments && D.ceiling && state.category === 'Todas' ? ClareiaView.ufStandings(all()) : new Map();
    const amount = p => projects ? p.approved : amendments ? Math.abs(amendmentPaid(p)) : Math.abs(value(p));
    const shown = p => projects ? approvedText(p) : amendments ? money(amendmentPaid(p)) : money(value(p));
    const max = Math.max(1, ...ranked.map(amount));
    const ceilingNote = D.ceiling?.note;
    const heading = projects ? `Ranking de projetos aprovados · ${billsPeriod()}` : amendments ? `Ranking de emendas individuais pagas · ${escape(state.year)}` : `Comparativo de gastos · ${span()}`;
    const actionHint = projects ? 'ver definição' : amendments ? 'ver emendas' : 'ver cálculo';
    return `<section class="bar-section" id="comparison"><h2>${heading}</h2>${ranked.length ? '<button type="button" class="outline-button" data-action="csv-ranking">Baixar CSV</button>' : ''}<div class="bar-chart" id="bar-chart">${ranked.slice(0, state.barLimit).map((p, i) => {
      const s = standings.get(p.id);
      const use = s ? `${pctText(p)} do teto${ceilingNote ? '*' : ''}${s.total > 1 ? ` · ${s.rank}º maior uso do teto entre os ${s.total} de ${escape(s.uf)}` : ''}` : '';
      return `<button class="bar-row" data-action="evidence" data-id="${p.id}" aria-label="${escape(p.name)}, ${shown(p)}${use ? `, ${use}${ceilingNote ? ` (${escape(ceilingNote)})` : ''}` : ''}: ${actionHint}" style="--opacity:${Math.max(.25, 1 - i * .18)}"><span class="bar-rank">${String(i + 1).padStart(2, '0')}</span>${avatar(p)}<span class="bar-name">${escape(p.name)}</span><span class="track"><i style="width:${amount(p) / max * 100}%"></i></span><span class="bar-value">${shown(p)}${use ? `<small class="bar-use"${ceilingNote ? ` title="${escape(ceilingNote)}"` : ''}>${use}</small>` : ''}</span></button>`;
    }).join('')}</div>${listMore(ranked.length, state.barLimit, BAR_STEP, 'bars', 'deputados')}</section>`;
  }
  function downloadRankingCsv(scope, uf) {
    const isState = scope === 'state', projects = !isState && state.tab === 'projetos', amendments = !isState && state.tab === 'emendas';
    const people = isState
      ? all().filter(p => !p.noExercise && p.uf === uf).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      : projects ? projectRanking() : amendments ? amendmentRanking() : ranking();
    const metric = state.metric === 'mensal' ? 'média mensal' : 'total';
    const view = isState ? `Estado ${uf} · gastos · ${metric} · ${state.category}` : projects ? `Ranking de projetos aprovados · ${state.uf}` : amendments ? `Ranking de emendas individuais pagas (${state.year}) · ${state.uf}` : `Ranking de gastos (${state.tab}) · ${metric} · ${state.category} · ${state.uf}`;
    const rows = people.map((p, i) => ({
      position: isState ? null : i + 1, id: p.officialId, name: p.name, uf: p.uf ?? '', party: p.party ?? '',
      value: projects ? p.approved : amendments ? amendmentPaid(p) : Math.round(value(p, 'gastos')), warning: amendments ? '' : ClareiaView.csvWarning(p)
    }));
    const text = ClareiaView.rankingCsv({ version: index.snapshotId, year: state.year, period: projects ? billsPeriod() : amendments ? String(state.year) : span(), view, unit: projects ? 'projetos' : 'reais', rows });
    const href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = href;
    a.download = `clareia-${index.snapshotId.slice(0, 12)}-${isState ? uf : 'ranking'}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    toast(`CSV com ${rows.length} deputados preparado.`);
  }
  function editorialFollowUp() {
    if (state.tab === 'projetos' || state.tab === 'emendas') return '';
    const monthly = state.metric === 'mensal';
    return `<div class="editorial-follow-up"><span>Continue investigando</span><button type="button" data-metric="${monthly ? 'total' : 'mensal'}">${monthly ? 'E se compararmos o total do período?' : 'A ordem muda quando comparamos por mês?'} →</button></div>`;
  }
  function yearsCollecting() {
    return state.house !== 'senado' && !D.years.some(y => [2023, 2024].includes(Number(y.year)));
  }
  function yearCollectingNote() {
    return yearsCollecting() ? '<span class="year-collecting">Despesas de 2023 e 2024 em coleta e conferência; entram nas próximas semanas.</span>' : '';
  }
  function yearSelector() {
    const note = [D.partial ? D.partialLabel : '', D.provisional?.length ? `provisório: ${D.provisionalNote}` : ''].filter(Boolean).join(' · ');
    const label = note ? `<span class="year-partial">${escape(note)}</span>` : '';
    if (D.years.length < 2) return label;
    const options = D.years.map(y => `<option value="${y.year}"${String(y.year) === D.year ? ' selected' : ''}>${y.year}${y.partial ? ' (parcial)' : ''}</option>`).join('');
    return `<label class="year-select"><select data-year-select aria-label="Ano"${note ? ` title="${escape(note)}"` : ''}>${options}</select></label>`;
  }
  function ufSelector() {
    const options = [
      `<option value="Brasil"${state.uf === 'Brasil' ? ' selected' : ''}>Todos os estados</option>`,
      ...Object.entries(UF)
        .sort((a, b) => a[1][0].localeCompare(b[1][0], 'pt-BR'))
        .map(([uf, [name]]) => `<option value="${uf}"${state.uf === uf ? ' selected' : ''}>${escape(name)} · ${uf}</option>`)
    ].join('');
    return `<label class="uf-select" for="ranking-uf"><span>Estado</span><select id="ranking-uf">${options}</select></label>`;
  }
  async function switchYear(year) {
    syncURL();
    const url = new URL(location.href);
    if (String(year) === D.defaultYear) url.searchParams.delete('ano'); else url.searchParams.set('ano', year);
    url.searchParams.delete('destaque');
    location.assign(url);
  }
  // Monthly spend = totalCents ÷ count of months whose exercise is full or partial; with zero such months the senator has no monthly value and stays out of the monthly ranking.
  const senatorMonthly = s => ClareiaView.senatorMonthlyCents(s);
  const senatorExercised = s => ClareiaView.senatorExercisedMonths(s.months);
  // Senators with name: null stay in the ranking as "Senador(a) sem nome cadastrado (ID <id>)" in non-interactive rows, with no profile page or link.
  const senatorNamed = s => typeof s.name === 'string' && s.name.trim().length > 0;
  const senatorDisplayName = s => senatorNamed(s) ? s.name.trim() : `Senador(a) sem nome cadastrado (ID ${s.senatorId})`;
  const senatorPartyMonths = s => [...(s.months || [])].filter(m => m.party).sort((a, b) => a.month - b.month);
  const senatorParty = s => senatorPartyMonths(s).at(-1)?.party ?? null;
  const senatorPartyNote = s => {
    const withParty = senatorPartyMonths(s);
    if (!withParty.length) return null;
    const latest = withParty.at(-1).party, last = new Map();
    for (const m of withParty) last.set(m.party, m.month);
    const earlier = [...last].filter(([p]) => p !== latest).sort((a, b) => a[1] - b[1]);
    return earlier.length ? `antes ${earlier.map(([p, mo]) => `${p}, até ${monthNames[mo - 1].toLowerCase()}/${s.year}`).join('; ')}` : null;
  };
  const senatorUf = s => [...new Set((s.months || []).map(m => m.uf).filter(Boolean))].join(' / ');
  const senatorContextHtml = s => {
    const party = senatorParty(s), before = senatorPartyNote(s);
    return ['Senador(a)', party && partyToggle(party, before ? partyDetailText(party, before) : ''), senatorUf(s)].map((x, i) => i === 0 || i === 2 ? x && escape(x) : x).filter(Boolean).join(' · ');
  };
  const isPlainObj = v => typeof v === 'object' && v !== null && !Array.isArray(v);
  const isSafeNumRecord = obj => isPlainObj(obj) && Object.values(obj).every(v => typeof v === 'number' && Number.isSafeInteger(v));
  const isOptNullableStr = v => v === undefined || v === null || typeof v === 'string';
  const isValidSenatorPhoto = v => v === undefined || v === null || (typeof v === 'string' && /^\/senadores\/portraits\/\d+\.jpg$/.test(v));
  const validSenatorMonth = m => isPlainObj(m) && Number.isInteger(m.month) && m.month >= 1 && m.month <= 12 && typeof m.exercise === 'string' && m.exercise.length > 0 && isOptNullableStr(m.uf) && isOptNullableStr(m.party) && isOptNullableStr(m.codigoMandato) && isOptNullableStr(m.participation);
  const validSenatorCeiling = c => isPlainObj(c) && typeof c.codigoMandato === 'string' && c.codigoMandato.length > 0 && (c.uf === null || typeof c.uf === 'string') && Array.isArray(c.senatorIds) && c.senatorIds.length > 0 && c.senatorIds.every(id => Number.isSafeInteger(id)) && Number.isSafeInteger(c.spentCents) && Number.isSafeInteger(c.ceilingCents) && c.ceilingCents >= 0 && Number.isSafeInteger(c.monthsWithCeiling) && c.monthsWithCeiling >= 0 && c.monthsWithCeiling <= 12 && Number.isSafeInteger(c.computedMonths) && c.computedMonths >= 0 && c.computedMonths <= c.monthsWithCeiling && (c.monthsWithCeiling === 0 ? c.ceilingCents === 0 : c.ceilingCents > 0) && (c.note === null || typeof c.note === 'string');
  function validSenatorsIndex(raw) {
    if (!isPlainObj(raw) || raw.schema !== 'clareia.senators-index.v1' || !Array.isArray(raw.years)) return null;
    if (!raw.years.every(y => isPlainObj(y) && Number.isInteger(y.year) && typeof y.file === 'string' && /^\d{4}\.json$/.test(y.file))) return null;
    return raw;
  }
  function validSenatorsYear(raw) {
    if (!isPlainObj(raw) || raw.schema !== 'clareia.senators-year.v1' || typeof raw.publicationId !== 'string' || !raw.publicationId || !Number.isInteger(raw.year) || !Number.isSafeInteger(raw.totalCents) || !Number.isSafeInteger(raw.records) || !isOptNullableStr(raw.collectedAt) || !Array.isArray(raw.senators)) return null;
    for (const s of raw.senators) {
      if (!isPlainObj(s) || !Number.isInteger(s.senatorId) || !Number.isInteger(s.year) || (s.name !== null && typeof s.name !== 'string') || !Number.isSafeInteger(s.totalCents) || !Number.isSafeInteger(s.records) || !isValidSenatorPhoto(s.photo)) return null;
      if (!Number.isSafeInteger(s.unassignedCents)) return null;
      if (!isSafeNumRecord(s.byType) || !isSafeNumRecord(s.suppliers) || !isPlainObj(s.byMonth) || !Object.entries(s.byMonth).every(([month, values]) => /^(?:[1-9]|1[0-2])$/.test(month) && isSafeNumRecord(values))) return null;
      if (!Array.isArray(s.months) || !s.months.every(validSenatorMonth) || !isSafeNumRecord(s.review)) return null;
      if (!Array.isArray(s.ceiling) || !s.ceiling.every(validSenatorCeiling)) return null;
    }
    // The Senado lists mandate months through December even in the current year; months after the last expense month are not collected yet.
    if (raw.collectedAt && Number(raw.collectedAt.slice(0, 4)) === raw.year) {
      const last = Math.max(0, ...raw.senators.flatMap(s => Object.keys(s.byMonth).map(Number)));
      if (last) for (const s of raw.senators) s.months = s.months.filter(m => m.month <= last);
    }
    return raw;
  }
  let senatorsIndexPromise = null;
  const senatorsYearCache = new Map();
  const senatorState = { status: 'idle', year: null, data: null, index: null, error: null };
  function loadSenatorsIndex() {
    if (!senatorsIndexPromise) {
      senatorsIndexPromise = fetch('/senadores/index.json')
        .then(r => { if (!r.ok) throw new Error('Senadores indisponíveis'); return r.json(); })
        .then(raw => { const idx = validSenatorsIndex(raw); if (!idx) throw new Error('Índice de senadores inválido'); return idx; })
        .catch(err => { senatorsIndexPromise = null; throw err; });
    }
    return senatorsIndexPromise;
  }
  function loadSenatorsYear(year) {
    const key = String(year);
    if (!senatorsYearCache.has(key)) {
      senatorsYearCache.set(key, loadSenatorsIndex().then(idx => {
        const entry = idx.years.find(y => String(y.year) === key);
        if (!entry) return { index: idx, data: null, missingYear: true };
        return fetch(`/senadores/${entry.file}`)
          .then(r => { if (!r.ok) throw new Error('Ano de senadores indisponível'); return r.json(); })
          .then(raw => {
            const parsed = validSenatorsYear(raw);
            if (!parsed || String(parsed.year) !== key) throw new Error('Dados de senadores inválidos');
            return { index: idx, data: parsed, missingYear: false };
          });
      }).catch(err => { senatorsYearCache.delete(key); throw err; }));
    }
    return senatorsYearCache.get(key);
  }
  function ensureSenatorsLoaded() {
    if (!D.senators) return;
    if (senatorState.year === state.year && (senatorState.status === 'ready' || senatorState.status === 'loading' || senatorState.status === 'missing-year')) return;
    const reqYear = state.year;
    senatorState.status = 'loading';
    senatorState.year = reqYear;
    senatorState.error = null;
    loadSenatorsYear(reqYear).then(res => {
      if (senatorState.year !== reqYear) return;
      senatorState.index = res.index;
      if (res.missingYear) { senatorState.status = 'missing-year'; senatorState.data = null; }
      else { senatorState.status = 'ready'; senatorState.data = res.data; }
      if (state.house === 'senado' && $('#rank-slot')) refresh();
    }, () => {
      if (senatorState.year !== reqYear) return;
      senatorState.status = 'error';
      senatorState.data = null;
      senatorState.error = 'Não foi possível carregar os dados do Senado agora. Nenhum valor foi estimado.';
      if (state.house === 'senado' && $('#rank-slot')) refresh();
    });
  }
  const AMENDMENTS_UNAVAILABLE = 'Emendas indisponíveis nesta versão. Nenhum número foi estimado.';
  const amendmentsCache = new Map();
  const amendmentsState = { status: 'idle', byId: new Map() };
  let amendmentsProfileRun = 0;
  function validAmendmentsIndex(raw) {
    if (!isPlainObj(raw) || raw.schema !== 'clareia.amendments-index.v1' || !Array.isArray(raw.deputies)) return null;
    for (const d of raw.deputies) {
      if (!isPlainObj(d) || !Number.isInteger(d.deputyId) || !isSafeNumRecord(d.years)) return null;
    }
    return raw;
  }
  function validAmendmentsDeputy(raw) {
    if (!isPlainObj(raw) || raw.schema !== 'clareia.amendments-deputy.v1' || !Array.isArray(raw.rows)) return null;
    for (const r of raw.rows) {
      if (!isPlainObj(r) || !Number.isInteger(r.year) || typeof r.destination !== 'string' || !Number.isSafeInteger(r.committed) || !Number.isSafeInteger(r.liquidated) || !Number.isSafeInteger(r.paid) || !Number.isSafeInteger(r.carriedOver) || !Number.isSafeInteger(r.carriedCancelled) || !Number.isSafeInteger(r.carriedPaid)) return null;
    }
    return raw;
  }
  function fetchAmendmentsJson(url, validate) {
    if (!amendmentsCache.has(url)) {
      amendmentsCache.set(url, fetch(url)
        .then(r => { if (!r.ok) throw new Error(); return r.json(); })
        .then(raw => { const parsed = validate(raw); if (!parsed) throw new Error(); return parsed; })
        .catch(err => { amendmentsCache.delete(url); throw err; }));
    }
    return amendmentsCache.get(url);
  }
  function loadAmendmentsIndex() {
    if (typeof D.amendmentsIndexUrl !== 'function') return Promise.reject(new Error());
    return fetchAmendmentsJson(D.amendmentsIndexUrl(), validAmendmentsIndex).then(idx => {
      const wasReady = amendmentsState.status === 'ready';
      amendmentsState.byId = new Map(idx.deputies.map(d => [d.deputyId, d.years]));
      amendmentsState.status = 'ready';
      if (!wasReady && state.house === 'camara' && state.tab === 'emendas' && $('#rank-slot')) refresh();
      return idx;
    });
  }
  function loadAmendmentsDeputy(officialId) {
    if (typeof D.amendmentsUrl !== 'function') return Promise.reject(new Error());
    return fetchAmendmentsJson(D.amendmentsUrl(officialId), validAmendmentsDeputy);
  }
  function ensureAmendmentsIndex() {
    if (typeof D.amendmentsIndexUrl !== 'function') { amendmentsState.status = 'error'; return; }
    if (amendmentsState.status === 'ready' || amendmentsState.status === 'loading') return;
    amendmentsState.status = 'loading';
    loadAmendmentsIndex().then(() => {}, () => {
      amendmentsState.status = 'error';
      amendmentsState.byId = new Map();
      if (state.house === 'camara' && state.tab === 'emendas' && $('#rank-slot')) refresh();
    });
  }
  const amendmentPaid = p => {
    const years = amendmentsState.byId.get(p.officialId);
    return years && Object.hasOwn(years, state.year) ? years[state.year] : null;
  };
  const amendmentRanking = () => amendmentsState.status === 'ready'
    ? sortedBy(all().filter(p => amendmentPaid(p) !== null && inUF(p)), amendmentPaid)
    : [];
  function renderAmendmentsYears(rows) {
    const byYear = new Map();
    for (const r of rows) {
      let y = byYear.get(r.year);
      if (!y) { y = { year: r.year, committed: 0, liquidated: 0, paid: 0, carriedOver: 0, carriedCancelled: 0, carriedPaid: 0, destinations: [] }; byYear.set(r.year, y); }
      y.committed += r.committed;
      y.liquidated += r.liquidated;
      y.paid += r.paid;
      y.carriedOver += r.carriedOver;
      y.carriedCancelled += r.carriedCancelled;
      y.carriedPaid += r.carriedPaid;
      y.destinations.push(r);
    }
    return [...byYear.values()].sort((a, b) => b.year - a.year).map((y, i) => {
      const dests = [...y.destinations].sort((a, b) => b.paid - a.paid || a.destination.localeCompare(b.destination, 'pt-BR'));
      const body = `<div class="amendments-measures"><div class="amendments-measure"><span>Empenhado</span><strong>${money(y.committed)}</strong></div><div class="amendments-measure"><span>Liquidado</span><strong>${money(y.liquidated)}</strong></div><div class="amendments-measure"><span>Pago</span><strong>${money(y.paid)}</strong></div></div><p class="amendments-rap"><strong>Restos a pagar:</strong> Inscritos ${money(y.carriedOver)} · Cancelados ${money(y.carriedCancelled)} · Pagos ${money(y.carriedPaid)}</p><ul class="amendments-destinations">${dests.map(d => `<li class="amendments-dest"><span>${escape(d.destination)}</span><strong>${money(d.paid)}</strong></li>`).join('')}</ul>`;
      if (i === 0) return `<div class="amendments-year"><h4>Emendas de ${escape(y.year)}</h4>${body}</div>`;
      return `<details class="amendments-year amendments-past"><summary class="amendments-past-toggle"><span>Emendas de ${escape(y.year)}</span><strong>Pago ${money(y.paid)}</strong></summary><div class="amendments-past-body">${body}</div></details>`;
    }).join('');
  }
  async function hydrateProfileAmendments(p, run) {
    const slot = () => {
      if (run !== amendmentsProfileRun || !$('#detail').open) return null;
      const el = $('#profile-amendments');
      return el?.dataset?.amendmentsRun === String(run) ? el : null;
    };
    let idx;
    try { idx = await loadAmendmentsIndex(); }
    catch {
      const el = slot();
      if (el) el.innerHTML = `<h3>Emendas</h3><p class="records-note" role="alert">${AMENDMENTS_UNAVAILABLE}</p>`;
      return;
    }
    if (!slot()) return;
    if (!idx.deputies.some(d => d.deputyId === p.officialId)) {
      const el = slot();
      if (el) el.innerHTML = '<h3>Emendas</h3><p class="records-note">Sem emendas individuais ligadas a este deputado.</p><p class="context amendments-source">Fonte: Portal da Transparência (CGU), Emendas parlamentares.</p>';
      return;
    }
    let data;
    try { data = await loadAmendmentsDeputy(p.officialId); }
    catch {
      const el = slot();
      if (el) el.innerHTML = `<h3>Emendas</h3><p class="records-note" role="alert">${AMENDMENTS_UNAVAILABLE}</p>`;
      return;
    }
    const el = slot();
    if (!el) return;
    if (!data.rows.length) {
      el.innerHTML = '<h3>Emendas</h3><p class="records-note">Sem emendas individuais ligadas a este deputado.</p><p class="context amendments-source">Fonte: Portal da Transparência (CGU), Emendas parlamentares.</p>';
      return;
    }
    el.innerHTML = `<h3>Emendas</h3>${renderAmendmentsYears(data.rows)}<p class="context amendments-method">Apenas emendas individuais com ligação revisada de autoria. Empenhado, liquidado, pago e restos a pagar são medidas separadas e nunca são somadas entre si. Os valores são acumulados até a data do arquivo, por ano da emenda, e o destino é a localidade como a fonte escreve (valores nacionais ou múltiplos não são redistribuídos).</p><p class="context amendments-source">Fonte: Portal da Transparência (CGU), Emendas parlamentares.</p>`;
  }
  function senatorRanking(data, tab = state.tab, metric = state.metric) {
    const list = [];
    let excludedMonthly = 0;
    for (const s of data.senators) {
      const val = metric === 'mensal' ? senatorMonthly(s) : s.totalCents;
      if (val === null) { excludedMonthly++; continue; }
      list.push({ senator: s, value: val, exercised: senatorExercised(s) });
    }
    list.sort((a, b) => (tab === 'menos' ? a.value - b.value : b.value - a.value) || senatorDisplayName(a.senator).localeCompare(senatorDisplayName(b.senator), 'pt-BR') || a.senator.senatorId - b.senator.senatorId);
    return { list, excludedMonthly };
  }
  function senatorCards(period, ranked) {
    if (!ranked.length) return `<div class="empty-state"><b>Nenhum senador neste recorte.</b><p>${state.metric === 'mensal' ? 'Nenhum senador tem mês com exercício completo ou parcial neste ano.' : 'Não há senadores listados para este ano.'}</p></div>`;
    return ranked.slice(0, 3).map(({ senator: s, value: val, exercised }, i) => {
      const named = senatorNamed(s), name = senatorDisplayName(s), uf = senatorUf(s);
      const ctx = senatorContextHtml(s);
      const monthsPart = exercised > 0 ? ` · ${exercised} ${monthsWord(exercised)} no recorte` : '';
      const cap = `${state.metric === 'mensal' ? 'Média mensal' : 'CEAPS'} · ${period}${monthsPart}`;
      const portrait = named
        ? `<button type="button" class="portrait-button" data-action="senator-profile" data-senator-id="${s.senatorId}" aria-label="Abrir perfil de ${escape(name)}">${photo({ name, photo: s.photo ?? null }, true)}<span class="rank-number">0${i + 1}</span></button>`
        : `<div class="portrait-button">${photo({ name: 'S', photo: s.photo ?? null }, true)}<span class="rank-number">0${i + 1}</span></div>`;
      const amountEl = named
        ? `<button type="button" class="value-button" data-action="senator-profile" data-senator-id="${s.senatorId}" aria-label="${escape(name)}: ${money(val)}. Como chegamos nisso?">${compact(val)}</button>`
        : `<span class="value-button">${compact(val)}</span>`;
      const link = named ? `<a class="editorial-proof" href="${escape(withYear(senatorPath(s)))}" data-action="senator-profile" data-senator-id="${s.senatorId}">Como chegamos nisso? →</a>` : '';
      let spent = 0n, ceiling = 0n, ceilingMonths = 0;
      for (const entry of s.ceiling) {
        if (entry.monthsWithCeiling <= 0 || entry.ceilingCents <= 0) continue;
        spent += BigInt(entry.spentCents);
        ceiling += BigInt(entry.ceilingCents);
        ceilingMonths += entry.monthsWithCeiling;
      }
      let pill = '';
      if (ceiling > 0n) {
        const pct = senatorCeilingPct(spent, ceiling);
        const monthsLabel = `${ceilingMonths} ${monthsWord(ceilingMonths)} com teto`;
        pill = `<span class="ceiling-pill" role="img" title="Teto do assento, ${monthsLabel} (titular e suplentes somados)" aria-label="${escape(name)}: ${pct} do teto do assento, ${monthsLabel} (titular e suplentes somados)">${pct} do teto</span>`;
      }
      const proof = link || pill ? `<div class="card-proofs">${link}${pill}</div>` : '';
      return `<article class="rank-card editorial-card${named ? '' : ' is-unlinked'}" data-person="sen-${s.senatorId}">${portrait}<div class="card-info"><h3 class="person-name">${escape(name)}</h3><p class="editorial-person-context">${ctx}</p>${amountEl}<p class="card-caption">${cap}</p>${proof}</div></article>`;
    }).join('');
  }
  function senatorBarSection() {
    if (senatorState.status !== 'ready' || !senatorState.data) return '';
    const data = senatorState.data, { list: ranked } = senatorRanking(data);
    if (!ranked.length) return '';
    const max = Math.max(1, ...ranked.map(x => Math.abs(x.value)));
    return `<section class="bar-section" id="comparison"><h2>Comparativo de senadores · ${escape(data.year)}</h2><div class="bar-chart" id="bar-chart">${ranked.slice(0, state.barLimit).map(({ senator: s, value: val }, i) => {
      const named = senatorNamed(s), name = senatorDisplayName(s), inner = `<span class="bar-rank">${String(i + 1).padStart(2, '0')}</span>${avatar({ name: named ? name : 'S', photo: s.photo ?? null }, true)}<span class="bar-name">${escape(name)}</span><span class="track"><i style="width:${Math.abs(val) / max * 100}%"></i></span><span class="bar-value">${money(val)}</span>`;
      return named
        ? `<a class="bar-row" href="${escape(withYear(senatorPath(s)))}" data-action="senator-profile" data-senator-id="${s.senatorId}" aria-label="${escape(name)}, ${money(val)}: abrir perfil" style="--opacity:${Math.max(.25, 1 - i * .18)}">${inner}</a>`
        : `<div class="bar-row is-unlinked" style="--opacity:${Math.max(.25, 1 - i * .18)}">${inner}</div>`;
    }).join('')}</div>${listMore(ranked.length, state.barLimit, BAR_STEP, 'bars', 'senadores')}</section>`;
  }
  const senatorCeilingPct = (spentCents, ceilingCents) => {
    const n = BigInt(spentCents), d = BigInt(ceilingCents), neg = n < 0n, a = neg ? -n : n;
    const tenths = Number((a * 2000n + d) / (2n * d)) * (neg ? -1 : 1);
    return (tenths / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  };
  function senatorCeilingRanking(data) {
    const byId = new Map(data.senators.map(s => [s.senatorId, s]));
    const seats = new Map();
    for (const s of data.senators) {
      for (const entry of s.ceiling) {
        if (seats.has(entry.codigoMandato) || entry.monthsWithCeiling <= 0 || entry.ceilingCents <= 0) continue;
        seats.set(entry.codigoMandato, entry);
      }
    }
    const list = [...seats.values()].map(entry => ({
      entry,
      people: entry.senatorIds.map(id => {
        const sen = byId.get(id);
        return sen ? { id, name: senatorDisplayName(sen), named: senatorNamed(sen), senator: sen } : { id, name: `Senador(a) sem nome cadastrado (ID ${id})`, named: false, senator: null };
      }),
    }));
    list.sort((a, b) => {
      const lhs = BigInt(b.entry.spentCents) * BigInt(a.entry.ceilingCents);
      const rhs = BigInt(a.entry.spentCents) * BigInt(b.entry.ceilingCents);
      if (lhs !== rhs) return lhs > rhs ? 1 : -1;
      const nameA = a.people.map(p => p.name).join(', '), nameB = b.people.map(p => p.name).join(', ');
      return nameA.localeCompare(nameB, 'pt-BR') || (a.entry.codigoMandato < b.entry.codigoMandato ? -1 : a.entry.codigoMandato > b.entry.codigoMandato ? 1 : 0);
    });
    return list;
  }
  function senatorCeilingSection(data) {
    const ranked = senatorCeilingRanking(data);
    if (!ranked.length) return '';
    const rows = ranked.slice(0, state.senatorCeilingLimit).map(({ entry, people }, i) => {
      const pct = senatorCeilingPct(entry.spentCents, entry.ceilingCents);
      const peopleHtml = people.map(p => p.named
        ? `<a href="${escape(withYear(senatorPath(p.senator)))}" data-action="senator-profile" data-senator-id="${p.id}">${escape(p.name)}</a>`
        : `<span>${escape(p.name)}</span>`).join(', ');
      const meta = [
        entry.uf ? escape(entry.uf) : null,
        `${entry.monthsWithCeiling} ${monthsWord(entry.monthsWithCeiling)} com teto`,
        `${money(entry.spentCents)} de ${money(entry.ceilingCents)}`,
      ].filter(Boolean).join(' · ');
      const noteHtml = entry.note ? `<small class="senator-ceiling-note">${escape(entry.note)}</small>` : '';
      return `<li class="senator-ceiling-row" data-mandato="${escape(entry.codigoMandato)}" tabindex="-1"><span class="senator-ceiling-rank">${String(i + 1).padStart(2, '0')}</span><div class="senator-ceiling-info"><div class="senator-ceiling-people">${peopleHtml}</div><span class="senator-ceiling-meta">${meta}</span>${noteHtml}</div><span class="senator-ceiling-pct">${pct}</span></li>`;
    }).join('');
    return `<section class="senator-ceiling-section" id="senator-ceiling"><h2>% do teto por assento · ${escape(data.year)}</h2><ol class="senator-ceiling-list">${rows}</ol>${listMore(ranked.length, state.senatorCeilingLimit, BAR_STEP, 'senator-ceiling', 'assentos')}</section>`;
  }
  function senatorCutoff(data) {
    if (!data?.collectedAt) return '';
    const ms = [...new Set(data.senators.flatMap(s => (s.months || []).map(m => m.month)).filter(m => m >= 1 && m <= 12))];
    return ms.length ? `<p class="context cutoff">${escape(ClareiaView.cutoffLine(ms, data.year, data.collectedAt))}</p>` : '';
  }
  function senatorPeriod(data) {
    const months = data.senators.flatMap(s => s.months.map(m => m.month));
    return months.length ? `${monthNames[Math.min(...months) - 1]}–${monthNames[Math.max(...months) - 1]} ${data.year}` : '';
  }
  function senatorRankingSection() {
    let body = '';
    let period = '';
    if (senatorState.status === 'error') {
      body = `<div class="senators-error" role="alert"><p>${escape(senatorState.error)}</p></div>`;
    } else if (senatorState.status === 'missing-year') {
      const others = (senatorState.index?.years ?? []).filter(y => String(y.year) !== state.year);
      body = `<div class="senators-error" role="status"><p>Os dados de senadores não estão publicados para ${escape(state.year)}.</p>${others.length ? `<div class="action-row">${others.map(y => `<button type="button" class="outline-button primary" data-year="${escape(y.year)}">Ver ${escape(y.year)}</button>`).join('')}</div>` : ''}</div>`;
    } else if (senatorState.status !== 'ready' || !senatorState.data) {
      body = '<div class="senators-status" role="status">Carregando dados do Senado…</div>';
    } else {
      const data = senatorState.data, { list: ranked, excludedMonthly } = senatorRanking(data);
      period = senatorPeriod(data);
      const note = `Dados oficiais do Senado Federal (CEAPS) em ${escape(data.year)}: ${number(data.senators.length)} senadores, total publicado de ${money(data.totalCents)} (${number(data.records)} registros). Lançamentos sem tipo de despesa ficam fora dos totais.${state.metric === 'mensal' ? ` Gasto mensal divide o total pelos meses com exercício completo ou parcial${excludedMonthly ? `; ${excludedMonthly} ${excludedMonthly === 1 ? 'senador sem mês de exercício ficou' : 'senadores sem mês de exercício ficaram'} fora do ranking por mês` : ''}.` : ''} O % do teto é calculado por assento (titular e suplentes somados) e só nos meses com teto conhecido. <button class="text-button" data-action="methodology">Fontes e metodologia →</button>`;
      body = `<div class="cards">${senatorCards(period || data.year, ranked)}</div><p class="ranking-context">${note}</p>${senatorBarSection()}${senatorCeilingSection(data)}${editorialFollowUp()}`;
    }
    return `<section class="editorial-rank" id="rankings" aria-labelledby="editorial-rank-title">${landedOn('section', 'rankings') ? '<h1 class="landing-title">Rankings de gastos dos senadores</h1>' : ''}<h2 id="editorial-rank-title" class="sr-only">Senadores de ${escape(state.year)}</h2>${tabs()}<div class="editorial-controls"><div class="selects">${yearSelector()}<span class="real-year">${escape(period || `Senado · ${state.year}`)}${Number(state.year) === 2026 ? ' (parcial)' : ''}</span>${senatorCutoff(senatorState.data)}</div>${metricToggle()}</div>${body}</section>`;
  }
  function rankingSection() {
    if (state.house === 'senado') return senatorRankingSection();
    let menosRule = '';
    if (state.tab === 'menos') {
      const excluded = inScope().filter(p => !p.fullExercise).length;
      const count = excluded === 0 ? 'Nenhum deputado ficou de fora.' : excluded === 1 ? '1 deputado ficou de fora.' : `${excluded} deputados ficaram de fora.`;
      menosRule = `<p class="menos-rule">Além dessa base, só entram deputados que exerceram o mandato em todos os meses do período, com exercício confirmado nas fontes oficiais. Quem ficou poucos meses no cargo, como suplentes, gasta menos por estar menos tempo, não por economizar. ${count}</p>`;
    }
    const ufCeilingHint = state.uf === 'Brasil' && (state.tab === 'gastos' || state.tab === 'menos')
      ? '<p class="ranking-uf-hint">Estados com teto maior aparecem no topo. Escolha seu estado para comparar com quem tem o mesmo teto.</p>'
      : '';
    const noMetric = state.tab === 'projetos' || state.tab === 'emendas';
    const periodLabel = state.tab === 'projetos' && D.billsApproved && D.billsYears.length
      ? `Projetos apresentados em ${billsPeriod()}`
      : state.tab === 'emendas'
        ? `Emendas individuais · ano ${escape(state.year)}`
        : span();
    return `<section class="editorial-rank" id="rankings" aria-labelledby="editorial-rank-title">${landedOn('section', 'rankings') ? '<h1 class="landing-title">Rankings de gastos dos deputados</h1>' : ''}<h2 id="editorial-rank-title" class="sr-only">Deputados de ${state.year}</h2>${tabs()}<div class="editorial-controls"><div class="selects">${yearSelector()}${ufSelector()}<span class="real-year">${periodLabel}</span><p class="context cutoff">${cutoff()}</p></div>${noMetric ? '' : metricToggle()}</div><div class="cards">${cards()}</div>${ufCeilingHint}<p class="ranking-context">${rankNote()}</p>${menosRule}${barSection()}${editorialFollowUp()}</section>`;
  }
  function answerHTML() {
    if (!state.answer) return '';
    const answer = state.answer;
    if (answer.type === 'loading') return '<section class="answer" aria-live="polite"><p class="loading-note">Carregando…</p></section>';
    if (answer.type === 'unknown') return `<section class="answer" aria-label="Resposta da investigação"><div class="answer-message"><p>${escape(answer.message)}</p></div></section>`;
    if (answer.type === 'message') return `<section class="answer" aria-label="Resposta da investigação"><p class="eyebrow">Busca por regras locais</p><div class="answer-message"><h3>${escape(answer.title)}</h3><p>${escape(answer.message)}</p>${answer.links?.length ? `<div class="answer-links">${answer.links.join('')}</div>` : ''}${answer.switchYear ? `<p><button type="button" class="outline-button primary" data-year="${escape(answer.switchYear)}">Ver ${escape(answer.switchYear)}</button></p>` : ''}<div class="answer-next"><span>Tente:</span>${examples().slice(0, 2).map(q => `<button type="button" class="outline-button" data-question="${escape(q)}">${escape(q)}</button>`).join('')}</div></div></section>`;
    const ppl = answer.ids.map(person).filter(p => p && comparable(p));
    if (!ppl.length || ppl.length < answer.ids.length && answer.ids.length === 2) {
      const left = answer.ids.map(person).filter(p => p && !comparable(p));
      const why = left.map(p => `<p><strong>${escape(p.name)}</strong>: ${p.noExercise ? `não tem exercício de mandato confirmado em ${state.year}, então não há gastos para comparar.` : escape(exclusionNote(p))}</p>`).join('');
      return `<section class="answer"><p class="eyebrow">Resultado da investigação</p>${why || (state.tab === 'menos' && !answer.ids.length ? '<p>Nenhum deputado com exercício completo e confirmado neste recorte.</p>' : '<p>Nenhum deputado com exercício confirmado neste recorte.</p>')}</section>`;
    }
    const max = Math.max(1, ...ppl.map(p => Math.abs(value(p, answer.kind))));
    let summary = '';
    if (answer.type === 'compare') {
      const a = value(ppl[0], answer.kind), b = value(ppl[1], answer.kind), c = compareValues(a, b), x = escape(first(ppl[0])), y = escape(first(ppl[1]));
      summary = c.equal ? `${x} e ${y} têm o mesmo valor no recorte.` : c.percent === null ? `${x} registrou ${money(c.diff)} ${c.more ? 'a mais' : 'a menos'} em despesas no período do que ${y}. Sem percentual: o valor de ${b > 0 ? x : y} é ${b === 0 ? 'zero' : 'negativo'}, então não há base para uma porcentagem.` : `${x} registrou ${number(c.percent)}% ${c.more ? 'mais' : 'menos'} despesas no período.`;
    } else summary = `${escape(ppl[0].name)} ${answer.type !== 'rank' ? 'neste recorte' : state.tab === 'menos' ? 'tem o menor valor deste recorte' : 'lidera este recorte'}.`;
    const unit = state.category === 'Todas' ? 'Cota parlamentar' : label(state.category);
    return `<section class="answer" aria-label="Resultado da investigação"><p class="eyebrow">Resultado da investigação</p><div class="answer-bars">${ppl.map(p => `<div class="answer-row">${avatar(p)}<b>${escape(p.name)}</b><strong>${money(value(p, answer.kind))}</strong><span class="track"><i style="width:${Math.abs(value(p, answer.kind)) / max * 100}%"></i></span></div>`).join('')}</div><div class="answer-bottom"><div><p class="answer-summary">${summary}</p><p class="context">${escape(unit)} • ${span()}${state.metric === 'mensal' ? ' • média mensal' : ''}</p></div><div class="answer-actions"><button class="outline-button primary" data-action="answer-evidence">Como chegamos nisso? ${icon('external')}</button><button class="outline-button" data-action="share">${icon('share')} Compartilhar</button></div></div></section>`;
  }
  function handwrittenNote() {
    let index = 0;
    const lines = ['Todo número', 'tem uma', 'fonte.'];
    const letters = lines.map(line => `<span class="handwritten-line">${Array.from(line).map(char => {
      const delay = 500 + index++ * 75;
      return `<span class="handwritten-letter${char === ' ' ? ' handwritten-space' : ''}" style="--letter-delay:${delay}ms">${char === ' ' ? '&nbsp;' : escape(char)}</span>`;
    }).join('')}</span>`).join('');
    return `<p class="editorial-handwritten"><span class="sr-only">Todo número tem uma fonte.</span><span aria-hidden="true">${letters}</span></p>`;
  }
  function ceilingStep(everyone, step) {
    const out = everyone.filter(p => !usable(p)), idle = out.filter(p => p.noExercise).length, open = out.filter(p => !p.noExercise && p.use.missing?.length).length, none = out.length - idle - open;
    const parts = [idle && `${idle} sem exercício no ano`, open && `${open} com algum mês de exercício ou UF sem confirmação`, none && `${none} sem mês que entre na conta (retidos, parciais ou fora do mandato)`].filter(Boolean);
    return step(everyone.length - out.length, 'com % do teto da cota confirmada', parts.length ? `${out.length} sem: ${parts.join(', ')}.` : '');
  }
  function universe() {
    const everyone = all(), withData = everyone.filter(p => !p.noExercise), compared = everyone.filter(comparable);
    const step = (n, text, note) => `<li class="universe-step"><strong>${n}</strong><span>${text}</span>${note ? `<small>${note}</small>` : ''}</li>`;
    const noun = n => n === 1 ? 'deputado' : 'deputados';
    const lostData = everyone.length - withData.length, lostCompared = withData.length - compared.length;
    return `<section class="universe" id="universo" aria-labelledby="universe-title"><h2 id="universe-title" class="sr-only">Quem entra nas comparações</h2><details class="universe-details"><summary class="universe-summary">${compared.length} de ${everyone.length} deputados entram nas comparações. Por quê?</summary><ol class="universe-steps">${
      step(everyone.length, `${noun(everyone.length)} com mandato no recorte`, '')}${
      step(withData.length, 'com exercício confirmado ou despesas publicadas', lostData ? `${lostData} sem exercício confirmado nem despesa publicada.` : '')}${
      step(compared.length, `comparáveis: ao menos ${MIN_MONTHS} meses de exercício, sem mês em revisão`, lostCompared ? `${lostCompared} com menos meses de exercício ou algum mês em revisão.` : '')}${
      D.ceiling ? ceilingStep(everyone, step) : D.ceilingPending ? step('—', `limite de ${state.year} em conferência`, 'A porcentagem do teto da cota ainda não é mostrada para este ano.') : ''
    }</ol><button type="button" class="text-button" data-action="methodology">Como chegamos nisso? →</button></details></section>`;
  }
  function syncHouseElements() {
    const isSenado = state.house === 'senado';
    if (isSenado) closeSuggestions();
    for (const sel of ['#universo', '#answer-slot', '.search-wrap', '.editorial-search-examples', '.hero-shortcuts', '.header-search']) {
      const el = $(sel);
      if (el) el.hidden = isSenado || (sel === '.editorial-search-examples' && Boolean($('#query').value.trim()));
    }
  }
  function layout() {
    document.body.dataset.model = model;
    const senate = state.house === 'senado' ? senatorFeature() : null;
    const main = `<section class="editorial-hero"><${landing ? 'p' : 'h1'} class="editorial-title">O poder,<em>em números.</em></${landing ? 'p' : 'h1'}><div class="editorial-left"><p class="editorial-subtitle">Dados públicos para uma sociedade mais informada.</p>${searchForm()}<div class="editorial-search-examples" aria-label="Perguntas para experimentar"><span>Experimente:</span><button type="button" data-question="Quem mais gastou?">Quem mais gastou? ↗︎</button><button type="button" data-question="${escape(examples()[0])}">${escape(examples()[0])} ↗︎</button></div><nav class="hero-shortcuts" aria-label="Atalhos"><a href="#atlas">Meu estado</a><a href="#comparacao">Comparar</a><a href="/rankings">Rankings</a></nav></div><div class="hero-portrait" id="hero-portrait">${senate?.portrait ?? photo(person(state.featured), false, 'lg')}</div>${handwrittenNote()}<div class="editorial-feature" id="editorial-feature">${senate?.html ?? editorialFeature()}</div></section><div id="answer-slot" aria-live="polite">${answerHTML()}</div>${universe()}<div id="rank-slot">${rankingSection()}</div>`;
    $('#app').innerHTML = `<div class="site">${header()}<main id="main">${main}</main><footer class="footer"></footer></div>`;
    syncHouseElements();
  }
  // The featured person is a ranking position, so the label names the position instead of reading as a pick.
  const featureLabel = (index, least) => index < 0 ? 'Destaque' : `${index ? `${index + 1}º ` : ''}${least ? 'menor' : 'maior'} gasto do recorte`.replace(/^./, c => c.toUpperCase());
  function editorialFeature() {
    const p = person(state.featured);
    const choices = featureTop().map(c => `<button type="button" data-action="feature" data-id="${c.id}" aria-pressed="${c.id === p.id}">${avatar(c)}<span>${escape(first(c))}</span></button>`).join('');
    return `<p class="eyebrow">${featureLabel(featureTop().findIndex(c => c.id === p.id), state.tab === 'menos')} · dados oficiais</p><button class="feature-value" id="total" data-action="evidence" data-id="${p.id}" data-kind="gastos" data-amount="${value(p, 'gastos')}">${compact(value(p, 'gastos'))}</button><p>${state.metric === 'mensal' ? 'é a média mensal' : 'foi o total'} de despesas${state.category === 'Todas' ? '' : ' em ' + escape(label(state.category).toLowerCase())} de ${escape(p.name)} na cota parlamentar em ${span()}.</p><button class="text-button" data-action="evidence" data-id="${p.id}" data-kind="gastos">Como chegamos nisso? →</button><div class="feature-switch" role="group" aria-label="Escolha quem aparece no destaque"><span>Destaques</span>${choices}</div>`;
  }
  function senatorFeature() {
    const data = senatorState.data;
    const loading = senatorState.status === 'idle' || senatorState.status === 'loading';
    const top = senatorState.status === 'ready' ? senatorRanking(data).list.slice(0, 3) : [];
    if (!top.length) return { portrait: '', html: `<p role="status">${loading ? 'Carregando dados do Senado…' : 'Dados do Senado indisponíveis para este ano.'}</p>` };
    const { senator: s, value: val } = top.find(({ senator }) => String(senator.senatorId) === state.senatorFeatured) ?? top[0];
    const name = s.name?.trim() || '';
    const period = senatorPeriod(data) || data.year;
    const portrait = photo({ name, photo: s.photo ?? null }, true, 'lg');
    const choices = top.map(({ senator: c }) => `<button type="button" data-action="feature" data-id="${c.senatorId}" aria-pressed="${c === s}">${avatar({ name: c.name?.trim() || '', photo: c.photo ?? null }, true)}<span>${escape(c.name?.trim().split(' ')[0] || senatorDisplayName(c))}</span></button>`).join('');
    const proof = name ? `<a class="text-button" href="${escape(withYear(senatorPath(s)))}" data-action="senator-profile" data-senator-id="${s.senatorId}">Como chegamos nisso? →</a>` : '';
    const amount = name ? `<button type="button" class="feature-value" id="total" data-action="senator-profile" data-senator-id="${s.senatorId}">${compact(val)}</button>` : `<span class="feature-value" id="total">${compact(val)}</span>`;
    const html = `<p class="eyebrow">${featureLabel(top.findIndex(t => t.senator === s), state.tab === 'menos')} · dados oficiais</p>${amount}<p>${state.metric === 'mensal' ? 'é a média mensal' : 'foi o total'} de despesas de ${escape(senatorDisplayName(s))} na CEAPS em ${escape(period)}.</p>${proof}<div class="feature-switch" role="group" aria-label="Escolha quem aparece no destaque"><span>Destaques</span>${choices}</div>`;
    return { portrait, html };
  }
  function feature(id) {
    if (state.house === 'senado') {
      if (id === state.senatorFeatured) return;
      state.senatorFeatured = id;
      const { portrait, html } = senatorFeature();
      $('#editorial-feature').innerHTML = html;
      $('#hero-portrait').innerHTML = portrait;
      $('#editorial-feature [data-action="feature"][aria-pressed="true"]')?.focus({ preventScroll: true });
      return;
    }
    if (id === state.featured) return;
    const from = Number($('#editorial-feature .feature-value')?.dataset.amount) || 0;
    state.featured = id;
    $('#editorial-feature').innerHTML = editorialFeature();
    const portrait = $('#hero-portrait');
    portrait.innerHTML = photo(person(id), false, 'lg');
    syncURL();
    const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches && document.body.dataset.motion !== 'off';
    $('#editorial-feature [data-action="feature"][aria-pressed="true"]')?.focus({ preventScroll: true });
    if (!moving) return;
    portrait.animate([{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0)' }], { duration: 560, easing: 'cubic-bezier(.77,0,.175,1)' });
    const el = $('#editorial-feature .feature-value'), to = Number(el.dataset.amount), start = performance.now();
    const tick = now => { const t = Math.min(1, (now - start) / 420), e = 1 - Math.pow(1 - t, 3); el.textContent = t < 1 ? compact(Math.round(from + (to - from) * e)) : compact(to); if (t < 1 && el.isConnected) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  let tabMark = null;
  function scopeChip() {
    let chip = $('#scope-chip');
    if (!chip) { chip = document.createElement('div'); chip.id = 'scope-chip'; chip.className = 'scope-chip'; chip.setAttribute('role', 'status'); $('#answer-slot').before(chip); }
    const narrowed = state.house === 'camara' && (state.uf !== 'Brasil' || state.category !== 'Todas' || state.metric === 'mensal');
    chip.hidden = !narrowed;
    const scope = [state.uf === 'Brasil' ? null : state.uf, state.category === 'Todas' ? null : label(state.category), state.metric === 'mensal' ? 'Por mês' : null].filter(Boolean).join(' · ');
    chip.innerHTML = narrowed ? `<span>Filtrando: ${escape(scope)}</span><button type="button" data-action="reset" aria-label="Limpar filtros"><span aria-hidden="true">✕</span> Limpar</button>` : '';
    const dock = $('#dock-filter');
    if (dock) { dock.hidden = !narrowed; dock.innerHTML = narrowed ? `<span>${escape(scope)}</span><span aria-hidden="true">✕</span>` : ''; dock.setAttribute('aria-label', `Filtro ativo: ${scope}. Limpar filtros`); dock.parentElement?.dispatchEvent(new Event('scroll')); }
  }
  function markTab(animate = true) {
    const tabsEl = $('.editorial-rank .tabs'), on = tabsEl?.querySelector('[aria-selected="true"]');
    if (!on) return;
    tabsEl.querySelectorAll('[role="tab"]').forEach(t => { t.tabIndex = t === on ? 0 : -1; });
    const next = { x: on.offsetLeft, w: on.offsetWidth };
    if (animate && tabMark) { tabsEl.style.setProperty('--tab-x', tabMark.x + 'px'); tabsEl.style.setProperty('--tab-w', tabMark.w + 'px'); tabsEl.getBoundingClientRect(); }
    tabsEl.style.setProperty('--tab-x', next.x + 'px'); tabsEl.style.setProperty('--tab-w', next.w + 'px');
    tabMark = next;
  }
  function refresh() {
    state.popover = null;
    const focused = document.activeElement;
    const focusKey = focused?.dataset?.house ? ['house', focused.dataset.house] : focused?.dataset?.metric ? ['metric', focused.dataset.metric] : focused?.dataset?.tab ? ['tab', focused.dataset.tab] : null;
    const focusId = focused?.id === 'ranking-uf' ? 'ranking-uf' : null;
    const before = new Map([...document.querySelectorAll('.rank-card')].map(el => [el.dataset.person, el.getBoundingClientRect()]));
    const isSenado = state.house === 'senado';
    // Menos ranks only full exercise, so a featured deputy picked under another tab or by a search must still be eligible.
    if (!isSenado && state.tab === 'menos') {
      const eligible = ranking('gastos');
      if (eligible.length && !eligible.some(p => p.id === state.featured)) state.featured = eligible[0].id;
    }
    syncHouseElements();
    $('#rank-slot').innerHTML = rankingSection();
    const senate = isSenado ? senatorFeature() : null;
    if ($('#editorial-feature')) $('#editorial-feature').innerHTML = senate?.html ?? editorialFeature();
    const portrait = $('#hero-portrait'), portraitHTML = senate?.portrait ?? photo(person(state.featured), false, 'lg');
    if (portrait && portrait.innerHTML !== portraitHTML) portrait.innerHTML = portraitHTML;
    if (!isSenado && state.answer?.type === 'rank') state.answer.ids = ranking('gastos').slice(0, 3).map(p => p.id);
    if (!isSenado) $('#answer-slot').innerHTML = answerHTML();
    if (focusKey) document.querySelector(`[data-${focusKey[0]}="${focusKey[1]}"]`)?.focus({ preventScroll: true });
    else if (focusId) $(`#${focusId}`)?.focus({ preventScroll: true });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && document.body.dataset.motion !== 'off') document.querySelectorAll('.rank-card').forEach(el => {
      const old = before.get(el.dataset.person), now = el.getBoundingClientRect();
      if (old) el.animate([{ transform: `translate(${old.left - now.left}px,${old.top - now.top}px)`, opacity: .65 }, { transform: 'none', opacity: 1 }], { duration: 400, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    markTab();
    scopeChip();
    syncURL();
    document.dispatchEvent(new CustomEvent('clareia:change'));
  }
  // Words that name one category, matched at the start of a word in the normalized question. Generic words of the official names (parlamentar, atividade, federal, distrito, exceto, apoio) and "mandato" alone must never select a category.
  const categoryTerms = {
    'DIVULGAÇÃO DA ATIVIDADE PARLAMENTAR.': ['divulga'],
    'PASSAGEM AÉREA - SIGEPA': ['passage', 'aerea', 'aereo'],
    'LOCAÇÃO OU FRETAMENTO DE VEÍCULOS AUTOMOTORES': ['locac', 'fretamento', 'veiculo'],
    'COMBUSTÍVEIS E LUBRIFICANTES.': ['combust', 'lubrific'],
    'MANUTENÇÃO DE ESCRITÓRIO DE APOIO À ATIVIDADE PARLAMENTAR': ['escritorio'],
    'SERVIÇO DE TÁXI, PEDÁGIO E ESTACIONAMENTO': ['taxi', 'pedagio', 'estacionamento'],
    'HOSPEDAGEM ,EXCETO DO PARLAMENTAR NO DISTRITO FEDERAL.': ['hospedag'],
    'TELEFONIA': ['telefon'],
    'COMPLEMENTAÇÃO DO AUXÍLIO-MORADIA': ['auxilio', 'moradia']
  };
  const searchWords = text => norm(text).match(/[a-z0-9]+/g)?.join(' ') || '';
  const containsPhrase = (words, phrase) => ` ${words} `.includes(` ${phrase} `);
  function categoryFor(q) {
    const named = categories.flatMap(category => [label(category), category].map(name => ({ category, phrase: searchWords(name) })))
      .filter(({ phrase }) => phrase && containsPhrase(q, phrase))
      .sort((a, b) => b.phrase.length - a.phrase.length)[0];
    if (named) return named;
    return { category: categories.find(c => (categoryTerms[c] || []).some(term => new RegExp(`\\b${term}`).test(q))) };
  }
  function stateFor(words, query) {
    // In a sentence, unaccented "para" also needs a location cue.
    const named = Object.entries(UF).filter(([uf, [name]]) => containsPhrase(words, searchWords(name)) &&
      (uf !== 'PA' || words === 'para' || /\b(?:em|no|do) para\b/.test(words) || /\bpará(?=$|[^\p{L}])/iu.test(query)))
      .sort((a, b) => b[1][0].length - a[1][0].length)[0];
    if (named) return named[0];
    return Object.keys(UF).find(uf => words === norm(uf) || words.endsWith(` ${norm(uf)}`) || (
      containsPhrase(words, norm(uf)) && (new RegExp(`\\b${uf}\\b`).test(query) ||
        new RegExp(`\\b(?:em|no|na|de|do|da) ${norm(uf)}\\b`).test(words))
    ));
  }
  const comparisonQuestion = q => /\b(?:compar\w*|mais que|menos que|versus|vs)\b/.test(q);
  const asksAboutExpenses = q => /\b(?:gast\w*|despes\w*)\b/.test(q);
  const expenseRanking = q => (asksAboutExpenses(q) && /\b(?:mais|menos|maiores?|menores?)\b/.test(q)) ||
    /^(?:gastos|despesas|quem gastou)$/.test(q);
  const ATTENDANCE = /\b(?:faltou|faltas?|presenca|ausencia)\b/;
  const SALARY = /\bsalario|\bquanto (?:e que )?ganha|\bquanto (?:e que )?recebem? (?:um |uma |cada |o |os )?(?:deputad|parlamentar)|\bquanto (?:um |uma |cada |o |os )?(?:deputad|parlamentar)\w*(?: federal| federais)? (?:ganha|recebe)/;
  const MY_DEPUTY = /^(?:(?:quem|qual|quais|e|sao|o|os|a|as) )*(?:meus?|minhas?) (?:deputad[oa]s?|representantes?)(?: federal| federais)?$|^quem (?:me representa|representa a mim)(?: na camara)?$/;
  const wordSet = text => new Set(text.split(' '));
  // Only these may surround a state, or a category, for the sentence to mean "who represents it" or "spending on it".
  const LIST_WORDS = wordSet('quem quais qual sao e os as o a de do da dos das em no na pelo pela estado federal federais todos todas lista ver mostrar mostre me atuais camara meu meus minha minhas eleito eleitos eleita eleitas representam representa deputado deputados deputada deputadas representante representantes parlamentar parlamentares bancada');
  const SPEND_WORDS = wordSet('quem quais qual sao e foi os as o a de do da dos das em no na com para por estado federal federais quanto gasto gastos gasta gastam gastaram gastou despesa despesas valor total mes mensal media deputado deputados deputada deputadas');
  const only = (words, set, extra = () => false) => words.split(' ').every(w => !w || set.has(w) || /^20\d\d$/.test(w) || extra(w));
  const withoutPhrase = (words, phrase) => phrase ? ` ${words} `.replace(` ${phrase} `, ' ').trim() : words;
  function stateList(words, query) {
    // A lone "deputado Bahia" may be a surname, so the singular needs a preposition.
    if (!/\b(?:deputad[oa]s|representantes|bancada|parlamentares)\b/.test(words) && !(/\bdeputad[oa]\b/.test(words) && /\b(?:de|do|da|em|no|na)\b/.test(words))) return;
    const uf = stateFor(words, query);
    if (uf && only(withoutPhrase(withoutPhrase(words, searchWords(UF[uf][0])), norm(uf)), LIST_WORDS)) return uf;
  }
  function categorySentence(words, query) {
    const { category, phrase } = categoryFor(words);
    if (!category || !/\b(?:gast\w*|despesas?)\b/.test(words)) return false;
    const rest = withoutPhrase(words, phrase), uf = stateFor(rest, query);
    return only(uf ? withoutPhrase(withoutPhrase(rest, searchWords(UF[uf][0])), norm(uf)) : rest, SPEND_WORDS, w => (categoryTerms[category] || []).some(term => w.startsWith(term)));
  }
  // Enter answers these itself instead of taking a suggestion that happens to share their words.
  const isQuestion = query => { const words = searchWords(query); return Boolean(stateList(words, query)) || MY_DEPUTY.test(words) || ATTENDANCE.test(words) || SALARY.test(words) || categorySentence(words, query); };
  // The map and the presence section are drawn after fornecedores.json; a request made before that waits for them.
  function whenDrawn(selector, run) {
    if ($(selector)) run();
    else window.Clareia.pendingView = run;
  }
  function showState(uf) {
    askRun++;
    window.Clareia.pendingView = null;
    closeSuggestions();
    document.dispatchEvent(new CustomEvent('clareia:reset'));
    Object.assign(state, { house: 'camara', uf: 'Brasil', category: 'Todas', metric: 'total', tab: 'gastos', query: '', answer: null, barLimit: BAR_STEP });
    state.featured = featureTop()[0]?.id ?? state.featured;
    refresh();
    whenDrawn('#atlas', () => window.Clareia.openState(uf));
  }
  const stateChooser = () => `<label class="uf-select answer-state"><span>Seu estado</span><select data-state-pick><option value="">Escolha um estado</option>${Object.entries(UF).sort((a, b) => a[1][0].localeCompare(b[1][0], 'pt-BR')).map(([uf, [name]]) => `<option value="${uf}">${name}</option>`).join('')}</select></label>`;
  function leaveSearch() {
    closeSuggestions();
    askRun++;
    if (state.answer?.type === 'loading') {
      state.answer = null;
      refresh();
    }
  }
  function deputySearchProfile(id) {
    leaveSearch();
    D.loadSuppliers().then(() => openView(() => profile(id)), () => {});
  }
  let askRun = 0;
  function matchParty(query) {
    const key = norm(query.trim()).replace(/\s+/g, ' ');
    return partyEntries.find(([sigla, { name }]) => key === norm(sigla) || key === norm(name));
  }
  function navigateParty(slug) {
    leaveSearch();
    const target = withYear(partyPath(slug));
    openView(() => openRoute(parseRoute(partyPath(slug)), { target }));
  }
  // `fixed` holds filters the caller already decided (a shared link); they win over what the words imply. The answer is computed once, from the final state.
  // Questions the local rules cannot answer get the section that holds the data, never a guessed vote or a judgement.
  function outOfScope(q, words) {
    const links = [], salary = SALARY.test(q), judge = /corrup|roub|honest|melhor|pior/.test(q), vote = /votou|votaram|votac|voto|reforma|\bpec\b/.test(q);
    const named = all().filter(p => { const n = searchWords(p.name); return containsPhrase(words, n) || n.split(' ').filter(w => w.length > 2 && containsPhrase(words, w)).length >= 2; });
    if (named.length === 1 && !judge && !salary) links.push(`<button type="button" class="outline-button primary" data-question="${escape(named[0].name)}">Ver perfil de ${escape(named[0].name)}</button>`);
    if (D.votesApproved && vote) links.push('<a class="outline-button" href="#votacoes">Ver votações</a>');
    if (D.billsApproved && /projet|propost|\bpec\b/.test(q)) links.push('<a class="outline-button" href="#projetos">Ver projetos</a>');
    if (/emenda/.test(q)) links.push('<button type="button" class="outline-button" data-tab="emendas">Ver emendas</button>');
    if (D.senators && /senador/.test(q)) links.push('<button type="button" class="outline-button" data-house="senado">Ver senadores</button>');
    const text = `A busca responde sobre gastos da cota, nomes, estados e faltas.${links.length ? ' O resto está nos atalhos abaixo.' : ''}${vote ? ' A busca não deduz como alguém votou.' : ''}${judge ? ' O Clareia mostra dados oficiais e não diz quem é melhor, pior ou mais honesto.' : ''}`;
    return [links.some(l => !l.includes('data-question')) && !judge ? 'Isso fica em outra parte do site' : 'A busca não responde a essa pergunta', text, undefined, links];
  }
  // Newest year first; a year that fails to load is left out.
  const senatorsByYear = () => loadSenatorsIndex().then(index => Promise.all(index.years.map(entry => entry.year).sort((a, b) => b - a)
    .map(year => loadSenatorsYear(year).then(({ data }) => ({ year, senators: data?.senators.filter(senatorNamed) ?? [] }), () => ({ year, senators: [] })))));
  // A full name, or words that only one senator has, in the written year or else the most recent one.
  function findSenator(years, name, asked) {
    const rows = years.filter(y => !asked || String(y.year) === asked).flatMap(y => y.senators.map(senator => ({ year: y.year, senator })));
    const exact = rows.find(r => searchWords(r.senator.name) === name);
    if (exact) return exact;
    const partial = rows.filter(r => name.split(' ').every(w => containsPhrase(searchWords(r.senator.name), w)));
    if (new Set(partial.map(r => r.senator.senatorId)).size === 1) return partial[0];
  }
  function mayBeSenator(name, query) {
    const parts = name.split(' ');
    return parts.length > 1 && !/^(?:quem|qual|quais|quanto|como|onde)\b/.test(name) && !ATTENDANCE.test(name) && !SALARY.test(name) && !asksAboutExpenses(name) && !comparisonQuestion(name) &&
      !categoryFor(name).category && !stateList(name, query) && !MY_DEPUTY.test(name) && !all().some(p => parts.every(w => containsPhrase(searchWords(p.name), w)));
  }
  function ask(query, scroll = true, fixed = {}, senateChecked = false) {
    query = query.trim();
    if (!query) { $('#query').focus(); return; }
    askRun++;
    window.Clareia.pendingView = null;
    const party = matchParty(query);
    if (party) { navigateParty(party[1].slug); return; }
    const words = searchWords(query);
    const exact = all().filter(p => searchWords(p.name) === words);
    if (exact.length === 1) { deputySearchProfile(exact[0].id); return; }
    const year = words.match(/\b20\d{2}\b/)?.[0], name = words.replace(/\b20\d{2}\b/g, ' ').replace(/^ *senador(?:a)? /, '').replace(/ +/g, ' ').trim();
    if (D.senators && !senateChecked && mayBeSenator(name, query)) {
      const run = askRun, otherwise = () => { if (run === askRun) ask(query, scroll, fixed, true); };
      senatorsByYear().then(years => {
        const found = run === askRun && findSenator(years, name, year);
        if (!found) return otherwise();
        leaveSearch();
        $('#query').value = query;
        openView(() => openSenatorRoute({ type: 'senador', id: found.senator.senatorId }, senatorUrl(found.senator), found.year));
      }, otherwise);
      return;
    }
    state.query = query;
    if (state.house === 'senado') state.house = 'camara';
    // The category order and the monthly cells come from fornecedores.json, so an answer waits for it.
    if (!D.suppliersLoaded()) {
      const run = ++askRun, pendingQuery = state.query;
      state.answer = { type: 'loading' };
      refresh();
      D.loadSuppliers().then(() => {
        if (run !== askRun || state.house !== 'camara' || state.query !== pendingQuery) {
          if (run === askRun && state.answer?.type === 'loading') state.answer = null;
          return;
        }
        ask(pendingQuery, scroll, fixed, true);
      }, () => {
        if (run !== askRun || state.house !== 'camara' || state.query !== pendingQuery) {
          if (run === askRun && state.answer?.type === 'loading') state.answer = null;
          return;
        }
        state.answer = null;
        refresh();
      });
      return;
    }
    const q = norm(state.query), years = q.match(/\b20\d{2}\b/g);
    let message;
    const asked = years?.find(y => y !== state.year), askedPublished = asked && otherYears().includes(asked);
    if (askedPublished) message = ['Período de outro ano', `A pergunta cita ${asked}, mas você está vendo ${span()}.`, asked];
    else if (asked) message = ['Período fora desta versão', `Esta versão contém ${span()}. Outros períodos ainda não foram publicados.`];
    else if (MY_DEPUTY.test(words)) message = ['Quem representa você', 'No Brasil, cada deputado federal é eleito pelo estado inteiro, não por um distrito. Por isso, todos os deputados do seu estado representam você.', undefined, [stateChooser(), '<a class="outline-button" href="#atlas">Ver no mapa</a>']];
    else if (stateList(words, query)) {
      $('#query').value = query;
      showState(stateList(words, query));
      return;
    } else if (ATTENDANCE.test(words)) {
      if (D.attendanceVersion) {
        // A deputy named after a state is not a state filter.
        const uf = fixed.uf ?? stateFor(all().reduce((rest, p) => withoutPhrase(rest, searchWords(p.name)), words), query);
        if (uf) {
          Object.assign(state, { uf, category: 'Todas', metric: 'total', tab: 'gastos', attendanceLimit: BAR_STEP });
          state.featured = featureTop()[0]?.id ?? state.featured;
        }
        state.answer = null;
        $('#query').value = query;
        closeSuggestions();
        refresh();
        const selector = '.section-dock a[href="/presenca"]';
        // Sections above still grow after the first scroll on desktop, so a filtered answer stays anchored on the section.
        whenDrawn(selector, () => { $(selector).click(); if (uf) window.Clareia.landOnSection?.('presenca'); });
        return;
      }
      message = ['Presença no plenário', `Os dados de presença de ${state.year} ainda não foram publicados nesta versão.`];
    } else if (/projet|propost|votou|votaram|votac|voto|\bpec\b|reforma|corrup|roub|honest|melhor|pior|patrimon|emenda|president|senador|partido/.test(q) || SALARY.test(q)) message = outOfScope(q, words);
    if (!message) {
      const { category, phrase } = categoryFor(words);
      const uf = stateFor(phrase ? ` ${words} `.replace(` ${phrase} `, ' ').trim() : words, query);
      const compare = comparisonQuestion(words);
      const rank = expenseRanking(words) || (!compare && (
        (category && (uf || words === phrase || !words.includes(' ') || categorySentence(words, query))) ||
        (uf && [norm(uf), searchWords(UF[uf][0])].includes(words))
      ));
      const hits = p => searchWords(p.name).split(' ').filter((word, i) => (word.length > 2 || i === 0 && !/^(da|de|do|dos|das)$/.test(word)) && containsPhrase(words, word));
      let matches = rank && !compare ? [] : all().filter(p => hits(p).length);
      if (!compare && !asksAboutExpenses(words) && !words.split(' ').every(word =>
        matches.some(p => containsPhrase(searchWords(p.name), word)))) matches = [];
      // "Gabriel Mota" also hits every other Gabriel: drop whoever matched only words someone else matched with more.
      if (matches.length > 1) { const within = (a, b) => a.length < b.length && a.every(w => b.includes(w)); matches = matches.filter(p => !matches.some(q => within(hits(p), hits(q)))); }
      // A whole name wins over people who only carry that word: "Albuquerque" is not "AJ Albuquerque".
      if (compare && matches.length > 1) { const whole = p => hits(p).length === searchWords(p.name).split(' ').length, same = (a, b) => hits(a).join(' ') === hits(b).join(' '); matches = matches.filter(p => whole(p) || !matches.some(o => whole(o) && same(o, p))); }
      if (matches.length > 2) { const owners = w => matches.filter(p => hits(p).includes(w)).length, narrowed = matches.filter(p => hits(p).length > 1 || hits(p).some(w => owners(w) === 1)); if (narrowed.length === 2) matches = narrowed; }
      if (matches.length === 1 && compare) message = ['Qual é o outro representante?', `Escreva os dois nomes, como “${callName(matches[0])} mais que …”, ou escolha a dupla em Comparar.`, undefined, ['<a class="outline-button" href="#comparacao">Abrir Comparar</a>']];
      else if (matches.length > 2) message = ['Escolha duas pessoas para comparar', `Experimente: “${examples()[0]}”.`];
      else if (!matches.length && (!rank || compare)) message = ['', 'Não entendi a pergunta. Tente o nome de um parlamentar, um estado, uma categoria de gasto ou “quem mais faltou”.'];
      else {
        const least = matches.length ? /quem.*menos|menor gasto/.test(q) : /\b(?:menos|menores?)\b/.test(words);
        Object.assign(state, { metric: /por mes|mensal|media/.test(q) ? 'mensal' : 'total', category: category || 'Todas', tab: least ? 'menos' : 'gastos' }, rank && !compare && uf ? { uf } : {}, fixed);
        if (state.house === 'camara' && !(fixed === fromURL && initial.get('destaque'))) state.featured = featureTop()[0]?.id ?? state.featured;
        if (matches.length === 2) {
          matches.sort((a, b) => q.indexOf(norm(first(a))) - q.indexOf(norm(first(b))));
          state.answer = { type: 'compare', ids: matches.map(p => p.id), kind: 'gastos' };
        } else if (matches.length === 1) {
          state.answer = null;
          refresh();
          deputySearchProfile(matches[0].id);
          return;
        } else state.answer = { type: 'rank', ids: ranking('gastos').slice(0, 3).map(p => p.id), kind: 'gastos' };
      }
    }
    if (message) {
      const cleared = state.uf !== 'Brasil' || state.category !== 'Todas' || state.metric !== 'total' || state.tab !== 'gastos' || Boolean(window.Clareia.portalActive?.());
      document.dispatchEvent(new CustomEvent('clareia:reset'));
      state.uf = 'Brasil'; state.category = 'Todas'; state.metric = 'total'; state.tab = 'gastos';
      state.answer = message[0] ? { type: 'message', title: message[0], message: cleared ? `${message[1]} Os filtros ativos foram limpos.` : message[1], switchYear: message[2], links: message[3] } : { type: 'unknown', message: message[1] };
    }
    $('#query').value = state.query;
    closeSuggestions(); refresh();
    if (scroll) $('#answer-slot').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
  }
  // Views opened from inside the dialog keep a trail back; anything opened from the page starts a new one.
  let dialogTrail = [], dialogView = null, navigating = false;
  let dialogRevision = 0;
  function openView(render) {
    const nested = $('#detail').open && dialogView && session;
    if (nested) dialogTrail.push(dialogView); else dialogTrail = [];
    dialogView = { render, title: '' };
    if (nested) {
      session.d++; session.views.length = session.d;
      try { history.pushState({ clareia: session.id, d: session.d }, '', location.href); } catch { /* file previews may restrict history */ }
    }
    navigating = true;
    try { return render(); } finally { navigating = false; }
  }
  function goBack() {
    if (session?.live && session.d > 0) { history.back(); return; }
    const previous = dialogTrail.pop(); if (!previous) return;
    dialogView = previous; navigating = true;
    try { return previous.render(); } finally { navigating = false; }
  }
  function showDialog(title, html, resetScroll = true, route = null) {
    const dialog = $('#detail');
    dialogRevision++;
    // A view opened from outside the dialog (page click, direct link, timeline) starts a new trail and can be returned to.
    if (!navigating) { dialogTrail = []; dialogView = { render: route?.render ?? (() => showDialog(title, html, resetScroll, route)), title }; } else if (dialogView) dialogView.title = title;
    const back = dialogTrail.at(-1);
    if (back && !html.includes('data-action="back-to-list"')) html = `<button type="button" class="text-button dialog-back" data-action="dialog-back">← Voltar: ${escape(back.title)}</button>` + html;
    const opening = !dialog.open;
    if (opening) dialogTrigger = document.activeElement;
    dialog.classList.remove('records-wide');
    dialog.classList.toggle('deputy-profile', Boolean(route?.deputyProfile));
    $('#app').classList.toggle('direct-profile', Boolean(route?.routeHeading));
    // On a direct visit the dialog is the page: its title is the h1 unless the content brings one.
    const own = !dialogTrail.length && landing && route && parseRoute(route.url.split(/[?#]/)[0])?.type === landing.type;
    let heading = $('#detail-title');
    const tag = own && !html.includes('<h1') ? 'H1' : 'H2';
    if (heading.tagName && heading.tagName !== tag) {
      const next = document.createElement(tag);
      next.id = 'detail-title';
      heading.replaceWith(next);
      heading = next;
    }
    heading.textContent = title; $('#detail-body').innerHTML = html;
    const behind = own && $('.boot-content h1');
    if (behind) behind.outerHTML = `<p class="boot-title">${behind.innerHTML}</p>`;
    if (opening) dialog.showModal();
    recordView(title, html, resetScroll, route, opening);
    if (resetScroll) dialog.scrollTop = 0;
    const close = $('#detail .close-button');
    if (document.activeElement !== close) close.focus({ preventScroll: true });
  }
  // Every dialog is one history entry, and each view opened inside it is another, so Back and Forward walk the same trail as the buttons.
  let session = null, sessionSeq = 0, restoring = false, adopting = false, afterRestore = null;
  const pageTitle = { value: document.title };
  const writeHistory = (method, state, url) => {
    const pathname = location.pathname;
    try { history[method](state, '', url); } catch { /* file previews may restrict history */ }
    if (location.pathname !== pathname) document.dispatchEvent(new CustomEvent('clareia:route'));
  };
  function recordView(title, html, resetScroll, route, opening) {
    if (restoring) { if (route) document.title = route.title; return; }
    if (opening || !session) {
      pageTitle.value = location.pathname === '/' ? titles.home : document.title;
      session = { id: `${Date.now()}-${++sessionSeq}`, views: [], d: 0, live: true, base: adopting ? 'self' : 'beneath' };
      writeHistory(adopting ? 'replaceState' : 'pushState', { clareia: session.id, d: 0 }, route?.url ?? location.href);
    } else if (route) writeHistory('replaceState', history.state, route.url);
    if (route) document.title = route.title;
    session.views[session.d] = { render: dialogView?.render ?? (() => showDialog(title, html, resetScroll, route)), title, docTitle: document.title };
  }
  async function restoreView(index) {
    const view = session.views[index];
    session.d = index; session.live = true;
    dialogTrail = session.views.slice(0, index).map(v => ({ render: v.render, title: v.title }));
    dialogView = { render: view.render, title: view.title };
    restoring = true; navigating = true;
    try { await view.render(); } finally { restoring = false; navigating = false; }
    document.title = view.docTitle;
  }
  const slugOf = name => norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const deputyPath = p => `/deputado/${p.officialId}-${slugOf(p.name)}`;
  const senatorPath = s => `/senador/${s.senatorId}-${slugOf(s.name)}`;
  const senatorUrl = s => senatorPath(s) + (String(s.year) === D.defaultYear && state.year === D.defaultYear ? '' : `?ano=${s.year}`);
  const SAFE_VOTE_ID = /^[A-Za-z0-9._-]+$/;
  const isSafeVoteId = id => typeof id === 'string' && SAFE_VOTE_ID.test(id) && id !== '.' && id !== '..' && id.toLowerCase() !== 'index';
  // The Câmara source has '?' where a space after 'nº' was lost.
  const voteText = value => typeof value === 'string' ? value.replace(/nº\?(?=\d)/g, 'nº ').replace(/\s+/g, ' ').trim() : '';
  const voteObject = v => Array.isArray(v?.objects) ? v.objects.find(o => voteText(o?.title)) ?? v.objects[0] : null;
  const voteTitle = v => voteText(voteObject(v)?.title) || voteText(v?.description);
  const voteHeadline = v => voteText(v?.note) || voteTitle(v);
  function voteHeadingMarkup(v, tag, className, fallbackTitle = '') {
    const hasNote = Boolean(voteText(v?.note)), title = voteTitle(v) || fallbackTitle;
    const label = hasNote ? '<span class="vote-note-label">Nota do Clareia</span>' : '';
    const reference = hasNote && title ? `<span class="vote-note-reference">${escape(title)}</span>` : '';
    return `${label}<${tag} class="${className}">${escape(voteHeadline(v) || fallbackTitle)}</${tag}>${reference}`;
  }
  const voteSummary = v => {
    const summary = voteText(voteObject(v)?.summary);
    return summary !== voteTitle(v) && summary !== voteText(v?.description) ? summary : '';
  };
  const voteContext = v => voteSummary(v) || (voteText(v?.description) !== voteTitle(v) ? voteText(v?.description) : '');
  const voteResult = v => `${v?.approved === '1' || v?.approved === 1 || v?.approved === true ? 'Aprovado' : 'Rejeitado'} ${Number(v?.declared?.yes ?? 0)} a ${Number(v?.declared?.no ?? 0)}`;
  // The Câmara sends no quorum, so this is our reading of the Constitution: only said when a rejection with more Sim than Não needs it.
  const QUORUM = [[/^PLP\b/i, 'Projeto de lei complementar precisa de 257 votos Sim (maioria absoluta dos 513 deputados) para ser aprovado.'], [/^PEC\b/i, 'Proposta de emenda à Constituição precisa de 308 votos Sim (três quintos dos 513 deputados) para ser aprovada.']];
  const voteMajorityNote = v => {
    const approved = v?.approved === '1' || v?.approved === 1 || v?.approved === true;
    if (approved || !(Number(v?.declared?.yes ?? 0) > Number(v?.declared?.no ?? 0))) return '';
    const rule = QUORUM.find(([re]) => re.test(voteTitle(v)));
    return rule ? `${rule[1]} Nota do Clareia, não vem nos dados da Câmara.` : '';
  };
  let votesIndexPromise = null, votesIndexData = null;
  const voteDetailCache = new Map(), voteDetailData = new Map();
  function loadVotesIndex() {
    if (!votesIndexPromise) {
      votesIndexPromise = fetch(`${D.sharedBase}/votacoes/index.json`)
        .then(r => { if (!r.ok) throw new Error('Votações indisponíveis'); return r.json(); })
        .then(raw => { if (!isPlainObj(raw) || !Array.isArray(raw.votes)) throw new Error('Índice de votações inválido'); votesIndexData = raw; return raw; })
        .catch(err => { votesIndexPromise = null; throw err; });
    }
    return votesIndexPromise;
  }
  function loadVoteDetail(id) {
    if (!isSafeVoteId(id)) return Promise.reject(new Error('Identificador inválido'));
    if (!voteDetailCache.has(id)) {
      voteDetailCache.set(id, fetch(`${D.sharedBase}/votacoes/${encodeURIComponent(id)}.json`)
        .then(r => { if (!r.ok) throw new Error('Votação indisponível'); return r.json(); })
        .then(raw => { if (!isPlainObj(raw) || typeof raw.id !== 'string' || !Array.isArray(raw.rows)) throw new Error('Dados da votação inválidos'); voteDetailData.set(id, raw); return raw; })
        .catch(err => { voteDetailCache.delete(id); throw err; }));
    }
    return voteDetailCache.get(id);
  }
  // Someone who lands on another address reads that page's own h1, so the home headline is one only at "/".
  let landing = parseRoute(location.pathname);
  const landedOn = (type, key = '') => landing?.type === type && String((type === 'partido' ? landing.slug : landing.id) ?? '') === String(key);
  function atHome() {
    landing = null;
    const headline = $('p.editorial-title');
    if (headline) headline.outerHTML = `<h1 class="editorial-title" data-restored>${headline.innerHTML}</h1>`;
  }
  function parseRoute(path) {
    let parts; try { parts = path.split('/').filter(Boolean).map(decodeURIComponent); } catch { return { type: 'unknown' }; }
    if (!parts.length || (parts.length === 1 && parts[0] === 'index.html')) return null;
    if (parts[0] === 'deputado') { const m = parts.length === 2 ? /^(\d+)(?:-.*)?$/.exec(parts[1]) : null; return { type: 'deputado', id: m?.[1] ?? null, slug: m ? parts[1].slice(m[1].length + 1) : '' }; }
    if (parts[0] === 'senador') { const m = parts.length === 2 ? /^(\d+)(?:-.*)?$/.exec(parts[1]) : null; return { type: 'senador', id: m?.[1] ?? null, slug: m ? parts[1].slice(m[1].length + 1) : '' }; }
    if (parts[0] === 'estado' && parts.length === 2) return { type: 'estado', uf: parts[1].toUpperCase() };
    if (parts[0].toLowerCase() === 'partido') return { type: 'partido', slug: parts.length === 2 ? parts[1].toLowerCase() : null };
    if (parts.length === 1 && parts[0] === 'votacoes') return { type: 'votacoes' };
    if (parts[0] === 'votacao') return { type: 'votacao', id: parts.length === 2 ? parts[1] : null };
    if (parts.length === 1 && ['sobre', 'correcoes', 'metodologia', 'dados-abertos', 'apoie'].includes(parts[0])) return { type: 'page', name: parts[0] };
    if (parts.length === 1 && (parts[0] === 'rankings' || parts[0] === 'presenca')) return { type: 'section', id: parts[0] };
    return { type: 'unknown' };
  }
  const NOT_FOUND = {
    deputado: ['Deputado(a) não encontrado(a)', 'Não existe deputado(a) com este endereço nesta versão dos dados. Confira o link ou procure pelo nome na busca. Nenhum outro perfil foi exibido no lugar.'],
    senador: ['Senador(a) não encontrado(a)', 'Não existe senador(a) com este endereço nesta versão dos dados. Confira o link ou consulte o ranking do Senado. Nenhum outro perfil foi exibido no lugar.'],
    estado: ['Estado não encontrado', 'Este endereço não corresponde a nenhuma UF. Use a sigla de duas letras, como SP ou BA, ou escolha um estado no mapa.'],
    partido: ['Partido não encontrado', 'Não há deputados deste partido no recorte carregado. Confira o endereço ou procure pela sigla na busca.'],
    votacao: ['Votação não encontrada', 'Não existe votação com este endereço nesta versão dos dados. Confira o link ou consulte a lista de votações. Nenhuma outra votação foi exibida no lugar.'],
    unknown: ['Página não encontrada', 'Este endereço não existe no Clareia. Volte ao início para ver os rankings e a busca.']
  };
  function notFound(kind, url, docTitle) {
    const [title, text] = NOT_FOUND[kind];
    if (!docTitle && (kind === 'senador' || kind === 'deputado') && $('meta[property="og:type"]')?.content === 'profile') {
      const canonical = $('link[rel="canonical"]');
      if (canonical && new URL(canonical.href).pathname === new URL(url, location.origin).pathname) docTitle = $('meta[property="og:title"]')?.content;
    }
    showDialog(title, `<p class="records-note" role="alert">${text}</p><div class="action-row"><button type="button" class="outline-button primary" data-action="close">Ir para o início</button></div>`, true, { url, title: docTitle ?? `${title} | Clareia` });
  }
  let deputyRouteRun = 0;
  function openRoute(route, { initial = false, target = location.pathname + location.search } = {}) {
    deputyRouteRun++;
    if (route.type === 'section') {
      if (!window.Clareia.scrollToSection) return;
      if ($('#detail').open) closeFromHistory();
      if (!(initial ? window.Clareia.landOnSection : window.Clareia.scrollToSection)(route.id)) {
        const wasAdopting = adopting;
        adopting = true;
        try { notFound('unknown', target); } finally { adopting = wasAdopting; }
      } else document.title = pageTitle.value = titles[route.id];
      return;
    }
    const year = new URLSearchParams(location.search).get('ano');
    const explicit = /^\d{4}$/.test(year);
    if (route.type === 'senador') {
      if (initial) writeHistory('replaceState', null, '/' + homeQuery());
      openSenatorRoute(route, target, explicit ? year : state.year, explicit);
      return;
    }
    if (route.type === 'votacoes') {
      if (initial) writeHistory('replaceState', null, '/' + location.search);
      openVotesIndexRoute(target);
      return;
    }
    if (route.type === 'votacao') {
      if (initial) writeHistory('replaceState', null, '/' + location.search);
      openVoteRoute(route, target);
      return;
    }
    if (initial) writeHistory('replaceState', null, '/' + location.search);
    if (route.type === 'partido') {
      renderPartyDialog(route.slug, target);
      return;
    }
    const found = route.type === 'deputado' && route.id ? person(route.id) : null;
    if (found && !D.index.withoutData?.map(String).includes(route.id)) profile(found.id, { routeHeading: true });
    else if (route.type === 'deputado' && route.id) absentDeputy(route, target, explicit && year === D.year);
    else notFound(route.type, target);
  }
  const STANDARD_BALLOTS = new Set(['Sim', 'Não', 'Abstenção', 'Obstrução', 'semVoto']);
  const signedDiff = n => { const x = Number(n || 0); return x > 0 ? `+${x}` : String(x); };
  function partyRowCounts(row) {
    const c = isPlainObj(row.counts) ? row.counts : {};
    const sim = Number(c.Sim || 0), nao = Number(c['Não'] || 0), abst = Number(c['Abstenção'] || 0), obst = Number(c['Obstrução'] || 0), semVoto = Number(c.semVoto || 0);
    let outros = 0;
    for (const [k, val] of Object.entries(c)) if (!STANDARD_BALLOTS.has(k)) outros += Number(val || 0);
    const total = Array.isArray(row.deputies) ? row.deputies.length : sim + nao + abst + obst + outros + semVoto;
    return { sim, nao, abst, obst, outros, semVoto, total };
  }
  function partyDeputyList(people, format) {
    return `<ol class="party-deputy-ranking">${people.slice(0, 5).map(p => `<li><button type="button" data-action="profile" data-id="${escape(p.id)}">${avatar(p)}<span class="party-deputy-name"><strong>${escape(p.name)}</strong><small>${escape(p.uf)}</small></span><span class="party-deputy-value">${escape(format(p))}</span></button></li>`).join('')}</ol>`;
  }
  function renderPartyDialog(slug, target) {
    const party = partyEntries.find(([, p]) => p.slug === slug);
    const deputies = party ? all().filter(p => p.party === party[0]) : [];
    if (!deputies.length) { notFound('partido', target); return; }
    const [sigla, { name }] = party;
    const noData = new Set((D.index.withoutData ?? []).map(String));
    const spending = sortedBy(deputies.filter(p => !p.noExercise && !noData.has(p.id)), totalOf);
    const total = spending.reduce((sum, p) => sum + totalOf(p), 0);
    const missing = deputies.length - spending.length;
    const members = deputies.filter(p => !p.noExercise).length;
    const when = D.year === D.defaultYear ? 'hoje' : `ao fim de ${state.year}`;
    const partial = spending.filter(p => p.heldMonths?.length).length;
    const partialSpending = partial ? `<p class="records-note">${escape(number(partial))} ${partial === 1 ? 'deputado entra' : 'deputados entram'} com total parcial: há meses em revisão, fora da soma.</p>` : '';
    const missingSpending = missing ? `<p class="records-note">${escape(number(missing))} ${missing === 1 ? 'deputado sem dados neste ano não entra' : 'deputados sem dados neste ano não entram'} na soma.</p>` : '';
    let projects = '';
    if (D.billsApproved) {
      const collected = deputies.filter(p => p.approved !== null);
      const approved = collected.reduce((sum, p) => sum + p.approved, 0);
      const leaders = sortedBy(collected.filter(p => p.approved > 0), p => p.approved);
      const missingBills = deputies.length - collected.length;
      projects = `<section class="detail-section"><h3>Projetos aprovados</h3><p class="context">Projetos apresentados em ${escape(billsPeriod())}</p><p class="party-total">${escape(collected.length ? approvedText({ approved }) : pending)}</p>${missingBills ? `<p class="records-note">${escape(number(missingBills))} ${missingBills === 1 ? 'deputado sem dados de projetos não entra' : 'deputados sem dados de projetos não entram'} na soma.</p>` : ''}${leaders.length ? partyDeputyList(leaders, approvedText) : ''}</section>`;
    }
    const darkTile = slug === 'pcdob' || slug === 'solidariedade';
    const body = `<div class="party-profile">
      <header class="party-profile-head"><div class="party-logo${darkTile ? ' party-logo-dark' : ''}"><img src="/partidos/${escape(slug)}.webp" alt="Logo do ${escape(name)}" width="96" height="96" loading="lazy"></div>
      <div><p class="party-sigla">${escape(sigla)}</p><${landedOn('partido', slug) ? 'h1' : 'h3'}>${escape(name)}</${landedOn('partido', slug) ? 'h1' : 'h3'}><p class="context">${escape(number(members))} ${members === 1 ? 'deputado' : 'deputados'} no partido ${escape(when)}</p></div></header>
      <section class="detail-section"><h3>Gastos da cota parlamentar · ${escape(state.year)}</h3>
      <p class="party-total">${escape(money(spending.length ? total : null))}</p>
      <p class="records-note">Soma dos gastos de quem está no partido ${escape(when)}. Inclui despesas feitas antes de uma troca de partido; não é o gasto oficial do partido.</p>
      <p class="context party-average">Média por deputado: <strong>${escape(money(spending.length ? total / spending.length : null))}</strong></p>${missingSpending}${partialSpending}
      </section>
      <section class="detail-section"><h3>Quem mais gastou</h3>${spending.length ? partyDeputyList(spending, p => money(totalOf(p))) : '<p class="records-note">Nenhum dado de gastos neste ano.</p>'}</section>
      ${projects}
      <section class="detail-section"><h3>Como o partido votou</h3><p class="records-note">Partido na data de cada votação.</p>
      <div id="party-vote-history" aria-live="polite"><p class="records-note records-loading">Carregando votações…</p></div></section>
      <footer class="detail-section"><a class="text-button" href="/metodologia" data-action="methodology">Fontes e metodologia →</a></footer>
      </div>`;
    showDialog(sigla, body, true, { url: target, title: titles.party({ sigla, name, votes: D.votesApproved }), render: () => renderPartyDialog(slug, target) });
    void fillPartyVotes(sigla);
  }
  async function fillPartyVotes(sigla) {
    const selector = '#detail #party-vote-history', slot = $(selector);
    const active = () => slot && $('#detail').open && $(selector) === slot;
    const unavailable = '<p class="records-note">Votações indisponíveis agora.</p>';
    try {
      const { votes } = await loadVotesIndex();
      if (!active()) return;
      const results = await Promise.allSettled(votes.filter(v => isSafeVoteId(v?.id)).map(async v => {
        const detail = await loadVoteDetail(v.id);
        const row = detail.rows.find(row => row?.party === sigla);
        if (!row) return '';
        const { sim, nao, abst, obst, outros, semVoto } = partyRowCounts(row);
        const counts = [[sim, 'Sim'], [nao, 'Não'], [abst, 'Abstenção'], [obst, 'Obstrução'], [outros, 'outros'], [semVoto, 'sem voto']].filter(([n]) => n).map(([n, label]) => `${number(n)} ${label}`).join(' · ');
        return `<li class="party-vote-item"><a class="party-vote-link" href="/votacao/${escape(v.id)}" data-action="votacao" data-vote-id="${escape(v.id)}">${voteHeadingMarkup(v, 'strong', 'party-vote-title', voteTitle(detail))}<span class="party-vote-meta">${escape(day(v.date || detail.date))}</span><span class="party-vote-meta">${escape(counts)}</span></a></li>`;
      }));
      if (!active()) return;
      const items = results.map(result => result.status === 'fulfilled' ? result.value : '').join('');
      const failed = results.some(result => result.status === 'rejected');
      slot.innerHTML = items
        ? `<ul class="party-votes-list">${items}</ul>${failed ? '<p class="records-note">Algumas votações estão indisponíveis agora.</p>' : ''}`
        : failed ? unavailable : '<p class="records-note">Nenhuma votação-chave publicada tem dados deste partido.</p>';
    } catch {
      if (active()) slot.innerHTML = unavailable;
    }
  }
  function renderVotesIndexDialog(data, target) {
    const votes = (data.votes || []).filter(v => isPlainObj(v) && isSafeVoteId(v.id));
    const body = votes.length
      ? `<p class="dialog-subtitle">Votações nominais-chave da Câmara dos Deputados por partido.</p><ul class="party-votes-list">${votes.map(v => {
        const context = voteContext(v);
        return `<li class="party-vote-item"><a class="party-vote-link" href="/votacao/${escape(v.id)}" data-action="votacao" data-vote-id="${escape(v.id)}">${voteHeadingMarkup(v, 'strong', 'party-vote-title')}<span class="party-vote-meta">${escape(day(v.date))} · ${escape(voteResult(v))}</span>${context ? `<span class="vote-context">${escape(context)}</span>` : ''}</a></li>`;
      }).join('')}</ul>`
      : '<p class="records-note">Nenhuma votação-chave publicada nesta versão.</p>';
    showDialog('Votações por partido', body, true, { url: target, title: titles.votacoes });
  }
  // Public Turnstile site key. While it is empty nobody can vote: the poll only shows a vote already cast.
  const TURNSTILE_SITE_KEY = '0x4AAAAAAGZ3cjte1awX3XCn';
  const votePollMarkup = (placement, reserveSpace = false) => `<section class="visitor-poll" aria-labelledby="visitor-poll-title-${placement}" ${reserveSpace ? 'data-poll-pending inert' : 'hidden'}>
    <div class="visitor-poll-heading">
      <h3 id="visitor-poll-title-${placement}">Como os visitantes do Clareia votaram</h3>
    </div>
    <div class="visitor-poll-controls">
      <p class="visitor-poll-prompt">Vote para ver o placar.</p>
      <div class="visitor-poll-actions">
        <button type="button" class="visitor-poll-button" value="yes">${icon('check')} Sim</button>
        <button type="button" class="visitor-poll-button" value="no">${icon('cross')} Não</button>
      </div>
    </div>
    <div class="visitor-poll-result" tabindex="-1" hidden></div>
    <div class="visitor-poll-check"></div>
    <p class="visitor-poll-status" role="status"></p>
    <p class="visitor-poll-note">Enquete informal dos visitantes do Clareia — não é pesquisa estatística nem dado oficial da Câmara.</p>
  </section>`;
  const votePolls = new WeakMap();
  const POLL_MIN_FOR_SHARE = 30;
  const POLL_CHIPS_OPEN_MAX = 6;
  // Turnstile is loaded on the first vote, so a visit that never votes sends nothing to it.
  let turnstileScript = null;
  const turnstileToken = host => new Promise((resolve, reject) => {
    turnstileScript ??= new Promise((ready, failed) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = ready;
      script.onerror = () => { turnstileScript = null; script.remove(); failed(new Error()); };
      document.head.append(script);
    });
    turnstileScript.then(() => {
      const done = settle => value => { window.turnstile.remove(widget); settle(value); };
      const widget = window.turnstile.render(host, { sitekey: TURNSTILE_SITE_KEY, action: 'poll', appearance: 'interaction-only', callback: done(resolve), 'error-callback': done(reject) });
    }).catch(reject);
  });
  const canStore = () => {
    try { localStorage.setItem('clareia.poll', '1'); localStorage.removeItem('clareia.poll'); return true; } catch { return false; }
  };
  function validPollResult(data) {
    return (data?.choice === 'yes' || data?.choice === 'no') &&
      Number.isSafeInteger(data.yes) && Number.isSafeInteger(data.no) &&
      Number.isSafeInteger(data.revision) && data.revision >= 0 &&
      data.yes >= 0 && data.no >= 0 && data.yes + data.no > 0;
  }
  async function mountVotePoll(box, id, rows) {
    const key = `clareia.poll.${id}`, url = `/api/enquetes/${encodeURIComponent(id)}`;
    const controls = box.querySelector('.visitor-poll-controls'), resultBox = box.querySelector('.visitor-poll-result');
    const status = box.querySelector('.visitor-poll-status');
    const canVote = Boolean(TURNSTILE_SITE_KEY) && canStore();
    const readToken = () => {
      try { return localStorage.getItem(key); } catch { return null; }
    };
    const getToken = () => {
      const existing = readToken();
      if (existing) return existing;
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, token);
      return token;
    };
    let shownRevision = -1;
    const showPoll = () => {
      box.hidden = false;
      if (box.hasAttribute('data-poll-pending')) {
        box.removeAttribute('data-poll-pending');
        box.inert = false;
      }
    };
    const showResult = (data, focus = false) => {
      if (data.revision <= shownRevision) return;
      shownRevision = data.revision;
      const total = data.yes + data.no;
      const yes = data.choice === 'yes';
      const yesTenths = Math.round(data.yes / total * 1000);
      const small = total < POLL_MIN_FOR_SHARE;
      const sides = [['yes', 'Sim', yesTenths, data.yes], ['no', 'Não', 1000 - yesTenths, data.no]];
      resultBox.innerHTML = `<div class="visitor-poll-percentages${small ? ' is-small' : ''}">${sides.map(([side, label, tenths, count]) =>
        `<div data-side="${side}"><span class="visitor-poll-side">${label}</span><strong>${number(tenths / 10)}%</strong><small>${number(count)} ${count === 1 ? 'voto' : 'votos'}</small></div>`).join('')}</div>
        <div class="visitor-poll-bar" aria-hidden="true" style="--yes-share:${yesTenths / 10}%"></div>
        <p class="visitor-poll-tally">Seu voto foi ${yes ? 'Sim' : 'Não'}.</p>
        ${small ? '<p class="visitor-poll-sample">Poucos votos: percentuais ainda instáveis.</p>' : ''}
        <div class="visitor-poll-parties" hidden></div>
        ${canVote ? `<button type="button" class="text-button visitor-poll-change" value="${yes ? 'no' : 'yes'}">Trocar meu voto para ${yes ? 'Não' : 'Sim'}</button>` : ''}`;
      controls.hidden = true;
      resultBox.hidden = false;
      status.textContent = '';
      showPoll();
      if (focus) resultBox.focus();
      const partiesNote = resultBox.querySelector('.visitor-poll-parties');
      const showParties = officialRows => {
        if (!partiesNote.isConnected) return;
        const confirmed = officialRows.filter(({ row }) => row.party);
        const parties = confirmed.filter(({ counts }) => yes ? counts.sim > counts.nao : counts.nao > counts.sim)
          .map(({ row }) => row.label).sort((a, b) => a.localeCompare(b, 'pt-BR'));
        const chips = `<ul class="visitor-poll-chips">${parties.map(label => `<li>${escape(label)}</li>`).join('')}</ul>`;
        partiesNote.innerHTML = parties.length
          ? `<p>Seu voto coincidiu com a maioria em <strong>${parties.length} de ${confirmed.length} ${confirmed.length === 1 ? 'bancada' : 'bancadas'}</strong>, considerando só Sim e Não.</p>${parties.length > POLL_CHIPS_OPEN_MAX ? `<details><summary>Ver as bancadas</summary>${chips}</details>` : chips}`
          : '<p>Nenhum partido confirmado teve maioria de votos Sim e Não no mesmo sentido que você.</p>';
        partiesNote.hidden = false;
      };
      if (rows) showParties(rows);
      else void loadVoteDetail(id).then(v => showParties(v.rows.map(row => ({row, counts: partyRowCounts(row)})))).catch(() => {});
    };
    // Without totals from the server the prompt in the markup stays.
    const showTotals = data => {
      if (data?.choice !== null || ![data.yes, data.no].every(count => Number.isSafeInteger(count) && count >= 0)) return;
      const total = data.yes + data.no, prompt = controls.querySelector('.visitor-poll-prompt');
      if (!total) { prompt.textContent = 'Ninguém votou ainda. Seja o primeiro.'; return; }
      prompt.innerHTML = `<strong>${number(total)} ${total === 1 ? 'voto' : 'votos'} até agora</strong> <span aria-hidden="true">·</span> <span data-side="yes">Sim ${number(data.yes)}</span> <span aria-hidden="true">·</span> <span data-side="no">Não ${number(data.no)}</span>`;
      prompt.insertAdjacentHTML('afterend', `<div class="visitor-poll-bar" aria-hidden="true" style="--yes-share:${Math.round(data.yes / total * 1000) / 10}%"></div>`);
    };
    votePolls.set(box, {id, showResult});
    const publishResult = (data, focus = false) => {
      for (const mountedBox of document.querySelectorAll('.visitor-poll')) {
        const mounted = votePolls.get(mountedBox);
        if (mounted?.id === id) mounted.showResult(data, focus && mountedBox === box);
      }
    };
    // A poll that cannot load gives back the space it reserved, so the carousel never shows a blank block.
    const dropPoll = () => {
      if (!box.hasAttribute('data-poll-pending')) return;
      box.hidden = true;
      box.removeAttribute('data-poll-pending');
    };
    try {
      const token = readToken();
      const response = await fetch(url, { headers: token ? { 'X-Poll-Token': token } : {} });
      if (!box.isConnected) return;
      if (!response.ok || response.status === 204) return dropPoll();
      const data = await response.json();
      if (!box.isConnected) return;
      if (validPollResult(data)) publishResult(data);
      else if (canVote) showTotals(data);
    } catch { return dropPoll(); }
    if (!canVote) return dropPoll();
    showPoll();
    box.addEventListener('click', async event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const buttons = [...box.querySelectorAll('button')];
      buttons.forEach(btn => { btn.disabled = true; });
      status.textContent = resultBox.hidden ? 'Registrando voto…' : 'Alterando voto…';
      try {
        const proof = await turnstileToken(box.querySelector('.visitor-poll-check'));
        const save = () => fetch(url, { method: 'POST', headers: { 'X-Poll-Token': getToken(), 'X-Poll-Choice': button.value, 'X-Turnstile-Token': proof } });
        const response = await (navigator.locks ? navigator.locks.request(key, save) : save());
        if (response.status === 429) {
          status.textContent = 'Muitas tentativas. Aguarde um minuto e tente novamente.';
          return;
        }
        if (response.status === 409) {
          controls.hidden = true;
          status.textContent = 'Esta enquete foi encerrada.';
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!validPollResult(data)) throw new Error();
        publishResult(data, true);
        status.textContent = '';
      } catch {
        status.textContent = 'Não foi possível confirmar seu voto. Tente novamente.';
      } finally {
        buttons.forEach(btn => { btn.disabled = false; });
      }
    });
  }
  function renderVoteDialog(v, target) {
    const title = voteTitle(v), dateText = day(v.date), resultText = voteResult(v);
    const rows = (Array.isArray(v.rows) ? v.rows : []).map(row => ({ row, counts: partyRowCounts(row) }));
    rows.sort((a, b) => {
      if (a.row.party === null && b.row.party === null) return String(a.row.label || '').localeCompare(String(b.row.label || ''), 'pt-BR');
      if (a.row.party === null) return 1;
      if (b.row.party === null) return -1;
      const aTot = a.counts.total, bTot = b.counts.total;
      const cmp = aTot > 0 && bTot > 0
        ? b.counts.sim * aTot - a.counts.sim * bTot
        : (bTot > 0 ? b.counts.sim / bTot : 0) - (aTot > 0 ? a.counts.sim / aTot : 0);
      if (cmp !== 0) return cmp;
      return String(a.row.label || '').localeCompare(String(b.row.label || ''), 'pt-BR');
    });
    const seen = key => rows.some(r => r.counts[key] > 0);
    const legendItems = [['Sim', 'seg-sim', 'sim'], ['Não', 'seg-nao', 'nao'], ['Abstenção', 'seg-abstencao', 'abst'], ['Obstrução', 'seg-obstrucao', 'obst'], ['Outros', 'seg-outros', 'outros'], ['Sem voto', 'seg-sem-voto', 'semVoto']].filter(([,, key]) => seen(key));
    const legendHtml = `<ul class="vote-legend" aria-label="Legenda dos votos">${legendItems.map(([lbl, cls]) => `<li><span class="vote-legend-swatch ${cls}" aria-hidden="true"></span>${escape(lbl)}</li>`).join('')}<li><span class="vote-legend-mark" aria-hidden="true"></span>Metade da bancada</li></ul>`;
    const mismatchHtml = v.matchesDeclared === false && isPlainObj(v.differences)
      ? `<p class="records-note vote-mismatch-note" role="note">A soma dos votos por partido diverge do placar declarado pela Câmara (Sim: ${escape(signedDiff(v.differences.yes))}, Não: ${escape(signedDiff(v.differences.no))}, Outros: ${escape(signedDiff(v.differences.other))}).</p>`
      : '';
    const rowsHtml = rows.map(({ row, counts }, i) => {
      const segs = [['Sim', counts.sim, 'seg-sim'], ['Não', counts.nao, 'seg-nao'], ['Abstenção', counts.abst, 'seg-abstencao'], ['Obstrução', counts.obst, 'seg-obstrucao'], ...(counts.outros > 0 ? [['Outros', counts.outros, 'seg-outros']] : []), ['Sem voto', counts.semVoto, 'seg-sem-voto']];
      const extraParts = segs.slice(1).filter(([, n]) => n > 0).map(([lbl, n]) => `${n} ${lbl}`);
      const barAria = `${row.label}: ${counts.sim} de ${counts.total} Sim${extraParts.length ? ', ' + extraParts.join(', ') : ''}`;
      const restParts = segs.slice(2).filter(([, n]) => n > 0).map(([lbl, n]) => lbl === 'Outros' ? `${n} ${n === 1 ? 'outro' : 'outros'}` : `${n} ${lbl.toLowerCase()}`);
      const restText = restParts.join(' · ');
      const barSegs = segs.filter(([, n]) => n > 0).map(([, n, cls]) => `<span class="vote-seg ${cls}" style="width:${(counts.total > 0 ? n / counts.total * 100 : 0).toFixed(4)}%"></span>`).join('');
      const deputies = (Array.isArray(row.deputies) ? row.deputies : []).map(d => {
        const p = person(String(d.id));
        return { id: d.id, name: p ? p.name : `ID ${d.id}`, href: p ? deputyPath(p) : `/deputado/${encodeURIComponent(String(d.id))}`, ballot: d.category === null || d.category === undefined || d.category === '' ? 'Sem voto' : String(d.category) };
      }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || Number(a.id) - Number(b.id));
      const depHtml = deputies.map(d => `<li class="party-deputy-item"><a href="${escape(d.href)}">${escape(d.name)}</a><span class="party-deputy-ballot">${escape(d.ballot)}</span></li>`).join('');
      const party = Object.hasOwn(PARTIES, row.party) ? PARTIES[row.party] : null;
      const label = `${escape(row.label)} <span class="party-vote-size">(${escape(counts.total)})</span>`;
      const partyName = party
        ? `<a class="party-vote-label party-vote-party-link" href="${escape(withYear(partyPath(party.slug)))}" data-action="partido" data-slug="${escape(party.slug)}">${label}</a>`
        : '';
      return `<li class="party-vote-row${counts.total <= 3 ? ' is-small' : ''}" data-party-row="${escape(row.party ?? '__unconfirmed')}"><div class="party-vote-summary">${partyName}<button type="button" class="party-vote-toggle" data-action="toggle-party" aria-expanded="false" aria-controls="party-deputies-${i}"${party ? ` aria-label="Votos dos deputados de ${escape(row.label)}"` : ''}><span class="party-vote-head"><span class="party-vote-name">${party ? '<strong class="party-vote-label-space" aria-hidden="true">&nbsp;</strong>' : `<strong class="party-vote-label">${label}</strong>`}${restText ? `<span class="party-vote-rest">${escape(restText)}</span>` : ''}</span><span class="party-vote-counts"><span class="pv-n pv-sim${counts.sim ? '' : ' is-zero'}"><b>${counts.sim}</b><span class="sr-only"> Sim</span></span><span class="pv-n pv-nao${counts.nao ? '' : ' is-zero'}"><b>${counts.nao}</b><span class="sr-only"> Não</span></span></span></span><span class="vote-bar" role="img" aria-label="${escape(barAria)}">${barSegs}</span></button></div><ul id="party-deputies-${i}" class="party-deputies" hidden>${depHtml}</ul></li>`;
    }).join('');
    const summary = voteSummary(v), description = voteText(v.description);
    const clamp = (cls, inner, n) => `<div class="vote-clamp-box"><p class="${cls} is-clamped" id="vote-text-${n}">${inner}</p><button type="button" class="text-button vote-more" data-action="toggle-clamp" aria-controls="vote-text-${n}" aria-expanded="false" hidden>Ler mais</button></div>`;
    const summaryHtml = summary ? clamp('vote-context', `<strong>Ementa da proposição</strong> ${escape(summary)}`, 'summary') : '';
    const descHtml = description && description !== title ? clamp('context vote-detail-desc', escape(description), 'desc') : '';
    const approved = v.approved === '1' || v.approved === 1 || v.approved === true;
    const decl = { yes: Number(v.declared?.yes ?? 0), no: Number(v.declared?.no ?? 0), other: Number(v.declared?.other ?? 0) };
    const declTotal = decl.yes + decl.no + decl.other;
    const share = n => (declTotal > 0 ? n / declTotal * 100 : 0).toFixed(3);
    const resultAria = `${approved ? 'Aprovado' : 'Rejeitado'}: ${decl.yes} Sim, ${decl.no} Não${decl.other ? `, ${decl.other} outros` : ''}`;
    const resultHtml = `<section class="vote-result ${approved ? 'is-approved' : 'is-rejected'}" aria-label="Resultado oficial da votação"><p class="vote-result-verdict">${approved ? 'Aprovado' : 'Rejeitado'}</p><p class="vote-result-date">${escape(dateText)} · Placar oficial da Câmara</p><dl class="vote-result-tally"><div class="is-sim"><dt>Sim</dt><dd>${number(decl.yes)}</dd></div><div class="is-nao"><dt>Não</dt><dd>${number(decl.no)}</dd></div>${decl.other ? `<div><dt>Outros</dt><dd>${number(decl.other)}</dd></div>` : ''}</dl><span class="vote-result-bar" role="img" aria-label="${escape(resultAria)}"><span class="vote-seg seg-sim" style="width:${share(decl.yes)}%"></span><span class="vote-seg seg-nao" style="width:${share(decl.no)}%"></span><span class="vote-seg seg-outros" style="width:${share(decl.other)}%"></span></span>${voteMajorityNote(v) ? `<p class="vote-majority-note">${escape(voteMajorityNote(v))}</p>` : ''}</section>`;
    const sourceUrl = `https://dadosabertos.camara.leg.br/api/v2/votacoes/${encodeURIComponent(v.id)}`;
    const html = `${voteHeadingMarkup(v, landedOn('votacao', v.id) ? 'h1' : 'h3', 'vote-detail-title')}${resultHtml}${summaryHtml}${descHtml}${votePollMarkup('detail')}<h4 class="party-vote-heading">Como votou cada bancada</h4><p class="party-sort-note">Bancadas ordenadas pela parcela de votos Sim entre os membros; partido não confirmado por último.</p>${mismatchHtml}${legendHtml}<div class="party-vote-columns" aria-hidden="true"><span>Sim</span><span>Não</span></div><ul class="party-vote-rows">${rowsHtml}</ul><p class="vote-source">Fonte: <a href="${escape(sourceUrl)}" target="_blank" rel="noopener noreferrer">Câmara dos Deputados, dados abertos</a></p><div class="action-row"><a class="outline-button" href="/votacoes" data-action="votacoes">Todas as votações</a></div>`;
    showDialog('Votação por partido', html, true, { url: target, title: titles.vote(title) });
    $('#detail').classList.add('records-wide');
    for (const box of document.querySelectorAll('#detail .vote-clamp-box')) {
      const text = box.firstElementChild, more = box.lastElementChild;
      more.hidden = text.scrollHeight <= text.clientHeight + 1;
      if (more.hidden) text.classList.remove('is-clamped');
    }
    void mountVotePoll($('#detail .visitor-poll'), v.id, rows);
  }
  let voteRouteRun = 0;
  async function openVotesIndexRoute(target) {
    const run = ++voteRouteRun, nav = navigating, wasRestoring = restoring;
    const later = fn => { navigating = nav; restoring = wasRestoring; try { fn(); } finally { navigating = false; restoring = false; } };
    if (votesIndexData) { renderVotesIndexDialog(votesIndexData, target); return; }
    const stillActive = () => run === voteRouteRun && $('#detail').open && $('#detail [data-vote-run]')?.dataset.voteRun === String(run);
    showDialog('Votações por partido', `<p class="records-note records-loading" data-vote-run="${run}" role="status">Carregando votações…</p>`, true, { url: target, title: titles.votacoes });
    let data;
    try { data = await loadVotesIndex(); }
    catch { if (stillActive()) later(() => notFound('votacao', target)); return; }
    if (stillActive()) later(() => renderVotesIndexDialog(data, target));
  }
  async function openVoteRoute(route, target) {
    const run = ++voteRouteRun, nav = navigating, wasRestoring = restoring;
    const later = fn => { navigating = nav; restoring = wasRestoring; try { fn(); } finally { navigating = false; restoring = false; } };
    if (!isSafeVoteId(route.id)) { notFound('votacao', target); return; }
    if (voteDetailData.has(route.id)) { renderVoteDialog(voteDetailData.get(route.id), target); return; }
    const stillActive = () => run === voteRouteRun && $('#detail').open && $('#detail [data-vote-run]')?.dataset.voteRun === String(run);
    showDialog('Votação por partido', `<p class="records-note records-loading" data-vote-run="${run}" role="status">Carregando votação…</p>`, true, { url: target, title: 'Votação por partido | Clareia' });
    let data;
    try { data = await loadVoteDetail(route.id); }
    catch { if (stillActive()) later(() => notFound('votacao', target)); return; }
    if (stillActive()) later(() => renderVoteDialog(data, target));
  }
  let senatorRouteRun = 0;
  async function openSenatorRoute(route, target, year = state.year, explicit = true) {
    const run = ++senatorRouteRun;
    if (!D.senators || !route.id) { notFound('senador', target); return; }
    const stillActive = () => run === senatorRouteRun && $('#detail').open && $('#detail [data-senator-run]')?.dataset.senatorRun === String(run);
    showDialog('Perfil do senador', `<p class="records-note records-loading" data-senator-run="${run}" role="status">Carregando dados do Senado…</p>`, true, { url: target, title: document.title });
    const loaded = await loadSenatorsYear(year).catch(() => null);
    if (!stillActive()) return;
    const matches = s => String(s.senatorId) === String(route.id) && senatorNamed(s);
    const found = loaded?.data?.senators.find(matches);
    if (found) {
      if (senatorState.year === String(year) && !senatorState.data) { senatorState.index = loaded.index; senatorState.data = loaded.data; senatorState.status = 'ready'; }
      senatorProfile(found, loaded.data);
      return;
    }
    const present = [], failed = [];
    await Promise.all((loaded?.index?.years ?? []).filter(y => String(y.year) !== String(year)).map(async y => {
      try {
        const other = await loadSenatorsYear(y.year);
        const senator = other.data?.senators.find(matches);
        if (senator) present.push({ year: y.year, senator, data: other.data });
      } catch { failed.push(y.year); }
    }));
    if (!stillActive()) return;
    if (!loaded || (!present.length && failed.length)) {
      showDialog('Dados indisponíveis', '<p class="records-note" role="alert">Não foi possível carregar os dados do Senado agora. Nenhum valor foi estimado.</p><div class="action-row"><button type="button" class="outline-button primary" data-action="close">Fechar</button></div>', true, { url: target, title: document.title });
      return;
    }
    if (!present.length) { notFound('senador', target); return; }
    present.sort((a, b) => a.year - b.year);
    const latest = present.at(-1);
    if (!explicit && failed.every(y => y < latest.year)) { senatorProfile(latest.senator, latest.data); return; }
    const years = present.map(p => String(p.year));
    const path = `/senador/${route.id}${route.slug ? '-' + route.slug : ''}`, link = y => `${path}${y === D.defaultYear ? '' : `?ano=${y}`}`;
    const title = `${latest.senator.name.trim()}: sem dados em ${year}`;
    showDialog(title, `<p class="records-note" role="alert">Este(a) senador(a) não tem dados publicados em ${escape(year)}. Há dados em ${years.map(escape).join(' e ')}.</p><div class="action-row">${years.map(y => `<a class="outline-button primary" href="${escape(link(y))}">Ver em ${escape(y)}</a>`).join('')}<button type="button" class="outline-button" data-action="close">Ir para o início</button></div>`, true, { url: target, title: `${title} | Clareia` });
  }
  const EXERCISE_LABEL = { full: 'Exercício completo', partial: 'Exercício parcial', outside: 'Fora do mandato', unknown: 'Exercício não confirmado', conflict: 'Exercício em revisão' };
  const profileSubscribe = '<aside class="profile-subscribe"><p><strong>Receba o que mudou toda semana.</strong> Um resumo gratuito do Projeto Clareia por e-mail, sem cadastro aqui no site.</p><a class="outline-button" href="https://clareiaorg.substack.com" target="_blank" rel="noopener">Assinar o resumo semanal</a></aside>';
  function afterProfilePaint(render) {
    const dialog = $('#detail'), revision = dialogRevision;
    requestAnimationFrame(() => setTimeout(() => {
      const active = () => dialog.open && dialogRevision === revision;
      if (active()) render($('#detail-body'), active);
    }, 0));
  }
  const senatorTitle = s => titles.senator({ name: s.name, party: senatorParty(s), uf: senatorUf(s) });
  function senatorProfile(s, yearData) {
    if (!senatorNamed(s)) return;
    const name = s.name.trim(), ctx = senatorContextHtml(s), exercised = senatorExercised(s), monthly = senatorMonthly(s);
    const route = { url: senatorUrl(s), title: senatorTitle(s), render: () => senatorProfile(s, yearData) };
    const heading = landedOn('senador', s.senatorId) ? 'h1' : 'h3';
    const emptyCount = Number(s.review?.['empty-type'] ?? 0);
    const emptyNote = emptyCount > 0
      ? `<p class="records-note" role="note">${number(emptyCount)} ${emptyCount === 1 ? 'lançamento sem tipo de despesa ficou' : 'lançamentos sem tipo de despesa ficaram'} fora dos totais desta página.</p>`
      : '<p class="records-note">Lançamentos sem tipo de despesa ficam fora dos totais.</p>';
    const cutoffHtml = yearData?.collectedAt && s.months?.length ? `<p class="context cutoff">${escape(ClareiaView.cutoffLine(s.months.map(m => m.month), s.year, yearData.collectedAt))}</p>` : '';
    const html = `<div class="profile-head">${avatar({ name, photo: s.photo ?? null }, true, 'lg')}<div><${heading}>${escape(name)}</${heading}><p class="context">${ctx} • Código Senado ${escape(s.senatorId)}</p><p class="context">CEAPS ${escape(s.year)} • ${number(s.records)} ${s.records === 1 ? 'registro' : 'registros'}</p>${cutoffHtml}${window.Clareia.profileFollowButton?.({ senatorId: s.senatorId, year: s.year, name, uf: senatorUf(s), photo: s.photo ?? null }) ?? ''}</div></div>` +
      `<div class="profile-stats"><div class="profile-stat"><span>Despesas em ${escape(s.year)}</span><strong>${money(s.totalCents)}</strong></div><div class="profile-stat"><span>Média por mês de exercício</span><strong>${monthly !== null ? money(monthly) : 'Sem mês de exercício'}</strong></div></div>` +
      `<p class="context">${exercised > 0 ? `${exercised} ${monthsWord(exercised)} com exercício completo ou parcial no ano.` : 'Sem exercício completo ou parcial no ano; fora do ranking por mês.'}</p>${emptyNote}` +
      `<p class="records-note senator-missing-note">Este perfil não mostra % do teto nem presença. No Senado, o teto da cota vale por assento: o titular e os suplentes somam os gastos contra um único teto mensal da UF. ${s.ceiling.some(e => e.monthsWithCeiling > 0 && e.ceilingCents > 0) ? 'Por isso o % aparece no ranking “% do teto por assento”, não aqui.' : `Para ${escape(s.year)} não há teto oficial conhecido, então ainda não há %.`} A presença dos senadores ainda não foi coletada.</p>`;
    showDialog('Perfil do senador', html, true, route);
    afterProfilePaint(body => {
      const types = Object.entries(s.byType).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
      const maxType = Math.max(1, ...types.map(([, v]) => Math.abs(v)));
      const byTypeHtml = types.length
        ? types.map(([tipo, cents]) => `<div class="category-row"><div class="category-head"><span>${escape(tipo)}</span><strong>${money(cents)}</strong></div><span class="track"><i style="width:${Math.abs(cents) / maxType * 100}%;opacity:.7"></i></span></div>`).join('')
        : '<p class="context">Nenhuma despesa registrada neste ano.</p>';
      const monthKeys = Object.keys(s.byMonth).map(Number).filter(m => m >= 1 && m <= 12).sort((a, b) => a - b);
      const byMonthHtml = monthKeys.length
        ? monthKeys.map(m => {
          const items = Object.entries(s.byMonth[String(m)]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
          const monthTotal = items.reduce((n, [, cents]) => n + cents, 0);
          return `<details class="amendments-past senator-month-group"><summary class="amendments-past-toggle"><span>${months[m - 1]} / ${escape(s.year)}</span><strong>${money(monthTotal)}</strong></summary><div class="amendments-past-body"><ul class="senator-sublist">${items.map(([tipo, cents]) => `<li class="senator-item"><span>${escape(tipo)}</span><strong>${money(cents)}</strong></li>`).join('')}</ul></div></details>`;
        }).join('')
        : '<p class="context">Nenhuma despesa por mês registrada neste ano.</p>';
      const allSuppliers = Object.entries(s.suppliers).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
      const topSuppliers = allSuppliers.slice(0, 10);
      const suppliersHtml = topSuppliers.length
        ? `<ul class="senator-sublist">${topSuppliers.map(([labelName, cents]) => `<li class="senator-item"><span>${escape(labelName)}</span><strong>${money(cents)}</strong></li>`).join('')}</ul>${allSuppliers.length > topSuppliers.length ? `<p class="context">Mostrando os ${topSuppliers.length} principais de ${number(allSuppliers.length)} fornecedores.</p>` : ''}`
        : '<p class="context">Nenhum fornecedor registrado neste ano.</p>';
      const exerciseRows = [...(s.months || [])].sort((a, b) => a.month - b.month).map(m => {
        const ex = EXERCISE_LABEL[m.exercise] || m.exercise;
        const warn = m.exercise !== 'full';
        const isSub = typeof m.participation === 'string' && /suplente/i.test(m.participation);
        const monthLabel = [months[m.month - 1] || `Mês ${escape(m.month)}`, m.party ? escape(m.party) : '', m.uf ? escape(m.uf) : ''].filter(Boolean).join(' · ');
        return `<li class="senator-month-row"><strong>${monthLabel}</strong><span class="senator-tags"><span class="senator-tag${warn ? ' senator-tag-warn' : ''}">${escape(ex)}</span>${isSub ? `<span class="senator-tag senator-tag-sub">${escape(m.participation)}</span>` : ''}</span></li>`;
      }).join('');
      const exerciseHtml = exerciseRows ? `<ul class="senator-months">${exerciseRows}</ul>` : '<p class="context">Sem cobertura mensal informada para este ano.</p>';
      body.insertAdjacentHTML('beforeend',
        `<section class="detail-section"><h3>Despesas por tipo</h3>${byTypeHtml}</section>` +
        `<section class="detail-section"><h3>Despesas por mês</h3>${byMonthHtml}</section>` +
        `<section class="detail-section"><h3>Principais fornecedores</h3>${suppliersHtml}</section>` +
        `<section class="detail-section"><h3>Exercício do mandato por mês</h3>${exerciseHtml}</section>` +
        `<div class="action-row profile-actions"><div class="profile-actions-secondary"><button type="button" class="outline-button" data-action="copy-senator-link" data-senator-id="${s.senatorId}" data-senator-year="${escape(s.year)}">${icon('share')}<span>Compartilhar</span></button><button type="button" class="outline-button" data-action="senator-share-image" data-senator-id="${s.senatorId}">Baixar imagem</button><button type="button" class="outline-button" data-action="methodology">Fontes e metodologia</button></div></div>` +
        profileSubscribe +
        `<div class="fixture-note">Dados oficiais do Senado Federal (CEAPS), versão ${escape((yearData?.publicationId || '').slice(0, 12))}. Verificações automáticas não são auditoria do gasto.</div>`);
    });
  }
  async function copySenatorLink(senatorId, button) {
    const loaded = await loadSenatorsYear(button.dataset.senatorYear ?? state.year).catch(() => null);
    const s = loaded?.data?.senators.find(x => String(x.senatorId) === String(senatorId) && senatorNamed(x));
    if (!s) return;
    const url = location.origin + senatorUrl(s);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: senatorTitle(s), text: `Despesas de ${s.name} no Senado, com dados oficiais.`, url }); return; } catch (error) { if (error?.name === 'AbortError') return; } }
    const copied = () => { toast('Link do perfil copiado.'); const label = button.querySelector('span') ?? button, text = label.textContent; label.textContent = 'Link copiado'; setTimeout(() => { if (label.isConnected) label.textContent = text; }, 2000); };
    try { if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(url); copied(); return; } catch { /* falls back to a selectable field */ }
    let box = $('#profile-link-box');
    if (!box) { box = document.createElement('div'); box.id = 'profile-link-box'; box.className = 'manual-share'; box.innerHTML = `<label for="profile-link">Copie o link do perfil</label><input id="profile-link" readonly value="${escape(url)}">`; button.closest('.action-row').after(box); }
    const field = $('#profile-link'); field.focus(); field.select();
    try { if (document.execCommand('copy')) copied(); } catch { /* the selected field is the fallback */ }
  }
  async function absentDeputy(route, target, explicit) {
    const run = deputyRouteRun, href = location.href, view = dialogView;
    const present = [], failed = [];
    await Promise.all(otherYears().map(async year => {
      try {
        const response = await fetch(`${D.yearBase(year)}/index.json`);
        if (!response.ok) throw new Error('Ano de deputados indisponível');
        const other = await response.json();
        if (other.scope.ids.map(String).includes(route.id) && !(other.withoutData ?? []).map(String).includes(route.id)) {
          const name = other.people?.find(p => String(p.id) === route.id)?.name;
          present.push({ year, name: typeof name === 'string' ? name.trim() : '' });
        }
      } catch { failed.push(year); }
    }));
    if (run !== deputyRouteRun || href !== location.href || view !== dialogView) return;
    const currentName = D.index.people?.find(p => String(p.id) === route.id)?.name || person(route.id)?.name;
    if (!present.length) { notFound('deputado', target, currentName ? `${currentName} | Clareia` : undefined); return; }
    present.sort((a, b) => a.year - b.year);
    const latest = present.at(-1);
    const path = `/deputado/${route.id}${route.slug ? '-' + route.slug : ''}`, link = y => `${path}${y === D.defaultYear ? '' : `?ano=${y}`}`;
    if (!explicit && failed.every(y => Number(y) < Number(latest.year))) { location.replace(link(latest.year)); return; }
    const name = present.findLast(p => p.name)?.name || currentName;
    const title = name ? `${name}: sem dados em ${D.year}` : `Sem dados em ${D.year}`;
    const years = present.map(p => p.year);
    showDialog(title, `<p class="records-note" role="alert">Este(a) deputado(a) não tem despesas publicadas em ${escape(D.year)}. Há dados em ${years.map(escape).join(' e ')}.</p><div class="action-row">${years.map(y => `<a class="outline-button primary" href="${escape(link(y))}">Ver em ${escape(y)}</a>`).join('')}<button type="button" class="outline-button" data-action="close">Ir para o início</button></div>`, true, { url: target, title: `${title} | Clareia` });
  }
  function closeFromHistory() { if (session) session.live = false; $('#detail').close(); }
  window.addEventListener('popstate', async () => {
    deputyRouteRun++;
    const st = history.state;
    if (session && st?.clareia === session.id && session.views[st.d]) { await restoreView(st.d); const after = afterRestore; afterRestore = null; after?.(); return; }
    const route = parseRoute(location.pathname);
    if (!route) { atHome(); document.title = pageTitle.value = titles.home; }
    if (route?.type === 'deputado' || route?.type === 'senador' || route?.type === 'partido' || route?.type === 'votacoes' || route?.type === 'votacao' || route?.type === 'section' || route?.type === 'unknown') {
      adopting = true;
      try { openRoute(route); } finally { adopting = false; }
    } else if ($('#detail').open) closeFromHistory();
  });
  const union = () => index.validation.sourceKind === 'annual-api-union';
  const sourceNote = () => `<div class="fixture-note">Dados oficiais da Câmara dos Deputados, versão ${escape(index.snapshotId.slice(0, 12))}. Verificações automáticas não são auditoria do gasto; revisão humana ampla ainda pende.</div>`;
  function sourceBlock(p) {
    return `<section class="detail-section"><div class="source-block">${icon('database')}<div><h3>Fonte oficial</h3><a href="https://dadosabertos.camara.leg.br/howtouse/2023-12-26-dados-ceap.html" target="_blank" rel="noopener noreferrer">Dados da cota parlamentar (CEAP) ↗︎</a><p>${union() ? 'Arquivo anual CEAP e API da Câmara, combinados porque nenhum está completo sozinho.' : 'Arquivo anual CEAP da Câmara.'} Cada registro leva ao arquivo de origem.</p></div></div></section>${sourceNote()}`;
  }
  function categoryBreakdown(p) {
    const list = categories.map(category => ({ category, total: sum(p.cells.filter(r => r.category === category)) })).filter(item => item.total !== 0).sort((x, y) => y.total - x.total);
    const max = Math.max(1, ...list.map(item => Math.abs(item.total)));
    return `<section class="detail-section"><h3>Despesas de ${escape(first(p))}</h3>${list.map(item => `<div class="category-row"><div class="category-head"><span>${escape(label(item.category))}</span><strong>${money(item.total)}</strong></div><small class="source-name">Nome na fonte: ${escape(item.category)}</small><span class="track"><i style="width:${Math.abs(item.total) / max * 100}%;opacity:.7"></i></span></div>`).join('')}<p class="context">Total do período: ${money(totalOf(p))}. ${state.category !== 'Todas' ? `O recorte atual usa apenas ${escape(label(state.category))}.` : ''}</p></section>`;
  }
  const monthSpan = ms => {
    const s = [...ms].sort((a, b) => a - b);
    return s.length > 2 && s.every((m, i) => i === 0 || m === s[i - 1] + 1) ? `${months[s[0] - 1]} a ${months[s.at(-1) - 1]}` : s.map(m => months[m - 1]).join(', ');
  };
  function ceilingEvidence(p) {
    const u = p.use, c = D.ceiling, why = { partial: 'mês parcial (posse ou afastamento no meio do mês): a cota é proporcional aos dias e a base de dias não é pública, então o mês fica fora das despesas e do limite', held: 'mês em revisão: fora da soma de despesas e do limite', noCeiling: 'sem teto confirmado' };
    const officialMonths = c.sources ? new Set(c.sources.filter(s => s.official).flatMap(s => s.months)) : null;
    const rows = u.counted.map(m => `<tr><td>${months[m.month - 1]}${officialMonths?.has(m.month) ? ' <small class="ceiling-official">(oficial)</small>' : ''}</td><td>${escape(m.uf)}</td><td>${money(m.expenseCents)}</td><td>${money(m.ceilingCents)}</td></tr>`).join('');
    const groupMap = new Map();
    for (const m of u.counted) { const key = `${m.uf}\0${m.ceilingCents}`, g = groupMap.get(key) ?? { uf: m.uf, ceilingCents: m.ceilingCents, count: 0 }; g.count++; groupMap.set(key, g); }
    const groups = [...groupMap.values()].map(g => `${escape(g.uf)}: ${g.count} ${monthsWord(g.count)} × ${money(g.ceilingCents)}`);
    const records = u.counted.reduce((n, m) => n + m.records, 0);
    const left = [...u.excluded.map(m => `<li><strong>${months[m.month - 1]}</strong>: ${why[m.reason]}.</li>`), ...(u.outside.length ? [`<li><strong>${u.outside.map(m => months[m - 1]).join(', ')}</strong>: fora do exercício do mandato, sem despesa; não contam como mês excluído.</li>`] : [])];
    const ranked = all().filter(comparable).filter(usable), above = ranked.filter(o => o.use.expenseCents > o.use.ceilingCents).length;
    const sourceLine = c.sources
      ? `(${c.sources.map(s => `${monthSpan(s.months)}: ${escape(s.act)} (${s.official ? `oficial, em vigor desde ${day(s.effectiveFrom)}` : `capturado em ${day(s.effectiveFrom)}`})`).join('; ')})`
      : `, ${escape(c.act)}, em vigor desde ${day(c.effectiveFrom)}`;
    const noteTail = c.note ? ` Nota: ${escape(c.note)}.` : '';
    const resultBox = c.note
      ? `<div class="calculation-result" title="${escape(c.note)}">${pctText(p)}*<small>do limite usado, calculado sobre as somas exatas em centavos</small><small class="ceiling-note">* ${escape(c.note)}</small></div>`
      : `<div class="calculation-result">${pctText(p)}<small>do limite usado, calculado sobre as somas exatas em centavos</small></div>`;
    showDialog('Como chegamos nisso?', `<p class="dialog-subtitle">A porcentagem do teto, passo a passo</p><p class="ceiling-warning"><strong>Atenção:</strong> ${above} de ${ranked.length} deputados comparáveis do país aparecem acima de 100% no ano. O limite usado aqui é só o valor base da UF: não inclui as passagens extras a Brasília pagas “além da cota” desde 2023, que nos dados aparecem como passagens comuns, nem os adicionais de líderes e de outros cargos. Por isso o % superestima o uso de muitos deputados. Use-o como referência entre estados, não como prova de que alguém passou do limite. Um mês isolado também pode passar de 100%, porque o saldo não usado acumula ao longo do ano.</p>
      <section class="evidence-step"><span class="step-number">1</span><div><h3>O que estamos calculando</h3><p>Quanto do limite mensal da cota parlamentar foi usado por ${escape(p.name)} em ${span()}: despesas ÷ limite, somados nos meses contados. A UF é a de representação em cada mês.</p></div></section>
      <section class="evidence-step"><span class="step-number">2</span><div><h3>Os ${u.counted.length} ${monthsWord(u.counted.length)} contados</h3><table class="data-table ceiling-table"><thead><tr><th>Mês</th><th>UF</th><th>Despesas</th><th>Limite da UF</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="2">Soma</th><td>${money(u.expenseCents)}</td><td>${money(u.ceilingCents)}</td></tr></tfoot></table></div></section>
      <section class="evidence-step"><span class="step-number">3</span><div><h3>Soma das despesas</h3><p>${records} registros oficiais, valor líquido, nos meses contados.</p><div class="calculation-result">${money(u.expenseCents)}<small>despesas dos meses contados</small></div></div></section>
      <section class="evidence-step"><span class="step-number">4</span><div><h3>Soma do limite</h3><p>${groups.join('; ')}.</p><div class="calculation-result">${money(u.ceilingCents)}<small>limite dos meses contados</small></div></div></section>
      <section class="evidence-step"><span class="step-number">5</span><div><h3>A divisão</h3><p>${money(u.expenseCents)} ÷ ${money(u.ceilingCents)} × 100</p>${resultBox}<div class="action-row"><button class="outline-button primary" data-action="records" data-id="${p.id}">Ver registros</button></div></div></section>
      <section class="evidence-step"><span class="step-number">6</span><div><h3>Meses fora da conta</h3>${left.length ? `${u.excluded.length ? `<p><strong>${u.excluded.length} ${monthsWord(u.excluded.length)} ${u.excluded.length === 1 ? "excluído" : "excluídos"}.</strong></p>` : ''}<ul class="ceiling-excluded">${left.join('')}</ul>` : '<p>Nenhum mês excluído: todos os meses de exercício entraram na conta.</p>'}</div></section>
      <p class="records-note" role="note">Limite: valor base mensal da UF${c.sources ? ' ' : ''}${sourceLine}.${noteTail} Não inclui adicionais de líderes e outros cargos. Um mês isolado pode passar de 100%, porque o saldo acumula no ano. Passagens extras a Brasília “além da cota” entram como passagens comuns e podem superestimar o %.</p>
      <div class="action-row"><button class="outline-button" data-action="methodology">Fontes e metodologia</button></div>${sourceNote()}`);
  }
  function ceilingMethod() {
    const c = D.ceiling;
    if (!c) return '';
    const howToRead = sourceLinks => `<div class="doc-callout"><p>Como ler: o saldo não usado acumula ao longo do ano (art. 13 do Ato 43), então um mês isolado pode passar de 100%. Os adicionais de líderes e de outros cargos e as missões do Parlamento do Mercosul não estão no limite usado. Os trechos aéreos extras a Brasília “além da cota”, previstos desde 2023, aparecem na fonte como passagens comuns e não estão no limite usado. Por isso muitos deputados aparecem acima de 100% no ano: o % superestima o uso e serve para comparar estados, não para afirmar que alguém passou do limite. O percentual não mede irregularidade, qualidade do mandato nem se relaciona a projetos ou votações. ${sourceLinks}.</p></div>`;
    const annexLink = `<a href="${escape(safeUrl(c.annexUrl))}" target="_blank" rel="noopener noreferrer">Ato da Mesa nº 43/2009, Anexo Único ↗︎</a>`;
    if (!c.sources) return `<h3>% do teto da cota usado</h3><p>Divide as despesas dos meses contados pelo limite mensal da cota da UF de representação nesses mesmos meses. O limite é o valor base do Anexo Único do <a href="${escape(safeUrl(c.annexUrl))}" target="_blank" rel="noopener noreferrer">Ato da Mesa nº 43/2009</a>, na redação dada pelo <a href="${escape(safeUrl(c.actUrl))}" target="_blank" rel="noopener noreferrer">Ato da Mesa nº 270/2023</a>, em vigor desde ${day(c.effectiveFrom)}. Contam os meses de exercício completo: o mês de posse ou afastamento no meio do mês, o mês em revisão e os meses fora do mandato ficam fora das duas somas. Só entram deputados comparáveis, e quem tem algum mês sem limite confirmado fica de fora, nunca com 0%.</p>${howToRead(`Fonte do limite: ${annexLink}`)}`;
    const official = c.sources.find(s => s.official), portal = c.sources.find(s => !s.official);
    const missingNames = (c.noCeilingMonths || []).map(m => months[m - 1].toLowerCase()).join(', ');
    const officialText = official ? `Em ${monthSpan(official.months).toLowerCase()}, o limite é o valor base oficial do Anexo Único do <a href="${escape(safeUrl(official.annexUrl))}" target="_blank" rel="noopener noreferrer">Ato da Mesa nº 43/2009</a>, na redação dada pelo <a href="${escape(safeUrl(official.actUrl))}" target="_blank" rel="noopener noreferrer">Ato da Mesa nº 270/2023</a>, em vigor desde ${day(official.effectiveFrom)}. ` : '';
    const missingText = missingNames ? `${missingNames.charAt(0).toUpperCase() + missingNames.slice(1)} não tem teto confirmado e fica fora das despesas e do limite. ` : '';
    const portalSpan = portal ? monthSpan(portal.months).toLowerCase() : '';
    const portalText = portal ? `${portalSpan.includes(' a ') ? 'De' : 'Em'} ${portalSpan}, os valores vêm da <a href="${escape(safeUrl(portal.annexUrl))}" target="_blank" rel="noopener noreferrer">página de gastos parlamentares da Câmara ↗︎</a> (capturados em ${day(portal.effectiveFrom)}). ` : '';
    const noteText = c.note ? `Nota: ${escape(c.note)}. ` : '';
    const sourceLinks = portal ? `Fontes do limite: ${annexLink} e <a href="${escape(safeUrl(portal.annexUrl))}" target="_blank" rel="noopener noreferrer">página da Câmara ↗︎</a>` : `Fonte do limite: ${annexLink}`;
    return `<h3>% do teto da cota usado</h3><p>Divide as despesas dos meses contados pelo limite mensal da cota da UF de representação nesses mesmos meses. ${officialText}${missingText}${portalText}${noteText}Contam os meses de exercício completo: o mês de posse ou afastamento no meio do mês, o mês em revisão, meses sem teto confirmado e os meses fora do mandato ficam fora das duas somas. Só entram deputados comparáveis, e quem tem algum outro mês sem limite confirmado fica de fora, nunca com 0%.</p>${howToRead(sourceLinks)}`;
  }
  function evidence(id, options = {}) {
    const kind = options.kind || state.tab;
    if (kind === 'emendas') { profile(id, { focusAmendments: true }); return; }
    if (person(id)?.noExercise && kind !== 'projetos') { showDialog('Sem exercício confirmado', `<p>${escape(person(id).name)} não tem exercício de mandato confirmado em ${state.year} nas fontes oficiais, e não há despesas nesse período. Por isso não aparece valor nem entra no ranking de gastos.</p>`); return; }
    const p = person(id), comparison = options.compare ? person(options.compare) : null;
    if (kind === 'projetos' && window.ClareiaData.billsApproved) { showDialog('Projetos aprovados', `<p class="records-note">${escape(p.name)} · ${billsPeriod()}</p><h3>${p.approved === null ? pending : approvedText(p)}</h3><p>Contamos PL, PLP e PEC apresentados em ${billsPeriod()} em que o deputado é proponente (autor), não apenas signatário, e que viraram norma jurídica: lei ordinária, lei complementar ou emenda constitucional, com a norma identificada no despacho oficial da Câmara.</p>${p.projects === null ? '' : `<p class="context">Apresentou ${number(p.projects)} como proponente no período; projetos apresentados não equivalem a leis aprovadas.</p>`}<p>A autoria e a situação de cada proposta estão na seção de atividade.</p><div class="action-row"><button class="outline-button" data-action="methodology">Fontes e metodologia</button></div>${sourceNote()}`); return; }
    if (kind === 'projetos') { showDialog('Projetos de lei', `<p class="records-note">Projetos de lei ainda não foram coletados nesta versão.</p><p>A próxima etapa inclui PL, PLP e PEC, separando autoria principal de coautoria. Nenhum número é mostrado antes da conferência.</p>${sourceNote()}`); return; }
    if (kind === 'teto' && p.use.status === 'ok') { ceilingEvidence(p); return; }
    const amount = value(p, 'gastos'), total = sum(cells(p));
    let formula = state.metric === 'mensal' ? `${money(total)} ÷ ${p.months} meses no recorte` : `Soma de ${count(cells(p))} registros = ${money(total)}`;
    let result = money(amount), resultCaption = state.metric === 'mensal' ? 'por mês no recorte' : 'no período';
    if (comparison) {
      const b = value(comparison, 'gastos'), c = compareValues(amount, b);
      if (c.percent === null) {
        formula = `${money(amount)} − ${money(b)}`;
        result = money(c.diff);
        resultCaption = c.equal ? 'valores iguais no recorte' : `${c.more ? 'a mais' : 'a menos'} no período, sem percentual: o valor de ${escape(first(comparison))} é ${b < 0 ? 'negativo' : 'zero'}`;
      } else {
        formula = `(${money(amount)} − ${money(b)}) ÷ ${money(b)} × 100`;
        result = `${number(c.percent)}%`;
        resultCaption = c.equal ? 'valores iguais no recorte' : `${c.more ? 'a mais' : 'a menos'} no período`;
      }
    }
    showDialog('Como chegamos nisso?', `<p class="dialog-subtitle">${comparison ? 'A comparação, passo a passo' : 'O cálculo, passo a passo'}</p>
      <section class="evidence-step"><span class="step-number">1</span><div><h3>O que estamos comparando</h3><p>Despesas da cota parlamentar (valor líquido) • ${span()}</p><p>${escape(p.name)}${comparison ? ` × ${escape(comparison.name)}` : ''}</p></div></section>
      ${exclusionNote(p) ? `<p class="records-note held-note" role="note">${exclusionNote(p)}</p>` : ''}
      <section class="evidence-step"><span class="step-number">2</span><div><h3>Quais registros entram</h3><p>${count(cells(p))} registros oficiais${comparison ? ` + ${count(cells(comparison))} de ${escape(comparison.name)}` : ''}, ${union() ? 'do arquivo anual e da API da Câmara' : 'do arquivo anual da Câmara'}. ${state.category !== 'Todas' ? `Categoria: ${escape(label(state.category))}.` : ''}</p><p>Identidade ligada ao ID oficial da Câmara ${escape(p.officialId)}${comparison ? ` e ${escape(comparison.officialId)}` : ''}. Cada valor foi convertido em centavos antes da soma.</p></div></section>
      <section class="evidence-step"><span class="step-number">3</span><div><h3>Como calculamos</h3><p>${formula}</p><div class="calculation-result">${result}<small>${resultCaption}</small></div><div class="action-row"><button class="outline-button primary" data-action="records" data-id="${p.id}">Ver registros</button></div></div></section>
      ${categoryBreakdown(p)}${sourceBlock(p)}`);
  }
  const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const date = s => new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  // The Câmara publishes ideDocumento 0 for internal phone charges (ramal, celular funcional, linha direta): an identifier placeholder, not an amount.
  const day = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : 'Não informada'; };
  const noDocument = r => String(r.documentId) === '0';
  const docLabel = r => noDocument(r) ? 'Sem documento fiscal (código 0 na fonte)' : `Documento ${escape(r.documentId)}`;
  const originLabel = r => r.origin === 'api' ? `Só na API (ausente do arquivo anual capturado em ${date(index.collectedAt)})` : r.origin === 'annual' ? 'Só no arquivo anual' : 'Arquivo anual e API';
  const recordRow = (p, r, who = false) => `<tr class="record-row" data-action="record" data-id="${p.id}" data-record="${escape(r.id)}"><td class="record-when">${monthNames[r.month]}/${state.year}<small>${docLabel(r.raw)}</small></td><td class="record-what"><span class="record-supplier">${escape(r.supplier)}</span><small class="record-meta">${escape(label(r.category))}${who ? ` · ${escape(first(p))}` : ''}<span class="record-extra"> · ${monthNames[r.month]}/${state.year} · ${docLabel(r.raw)}</span></small>${r.raw.origin ? `<small class="record-origin">${originLabel(r.raw)}</small>` : ''}${r.raw.restitutionCents ? `<small class="record-origin" data-restitution>${money(r.raw.restitutionCents)} devolvidos à Câmara</small>` : ''}${r.raw.financialBasis === 'unexplained-document-gap' ? `<small class="record-origin" data-clareia-note>Aviso do Clareia: faltam ${money(r.raw.documentGapCents)} para fechar com o valor do documento</small>` : ''}</td><td class="record-amount">${money(r.amount)}</td><td class="record-go"><button type="button" class="text-button" aria-label="Conferir registro de ${escape(r.supplier)}: ${docLabel(r.raw)}">Conferir →</button></td></tr>`;
  const byRecordOrder = (x, y) => x.month - y.month || y.amount - x.amount;
  const recordListHTML = (caption, rows, total) => `<table class="record-list"><caption class="sr-only">${caption}</caption><thead><tr><th>Competência / documento</th><th>Fornecedor / categoria</th><th>Valor líquido</th><th><span class="sr-only">Ação</span></th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="4">Nenhum registro neste recorte. Isso não afirma ausência de despesas fora da cobertura.</td></tr>'}</tbody><tfoot><tr><th colspan="2">Total</th><td><strong class="record-list-total">${money(total)}</strong></td><td>${rows.length} itens</td></tr></tfoot></table>`;
  // The record detail goes back to whichever list opened it, with the same rows and filter.
  const rememberList = reopen => { listOrigin = reopen; };
  async function backToList(personId, recordId) {
    await (listOrigin || (() => recordTable(person(personId))))();
    const row = [...document.querySelectorAll('#detail .record-row')].find(tr => tr.dataset.record === recordId);
    row?.querySelector('button')?.focus();
  }
  // Totals come from the summary; a deputy's records file is fetched only when one of their lists is opened.
  const recordCache = new Map(), recordsReady = new Set();
  let recordRun = 0;
  function loadRecords(p) {
    const id = p.officialId;
    if (!recordCache.has(id)) recordCache.set(id, fetch(D.recordsUrl(id)).then(r => { if (r.status === 404 && !p.cells.length) return []; if (!r.ok) throw new Error(); return r.json(); }).then(raw => { recordsReady.add(id); return raw.map(x => ({ id: x.id, date: x.date, month: x.month - 1, category: x.category, amount: x.cents, supplier: x.supplierLabel ?? x.supplier, raw: x })); }).catch(error => { recordCache.delete(id); throw error; }));
    return recordCache.get(id);
  }
  // While a file loads the dialog says so. A late result is dropped if a newer request started or another dialog replaced the note.
  async function withRecords(people, render) {
    const run = ++recordRun, waiting = people.some(p => !recordsReady.has(p.officialId)), stillWanted = () => run === recordRun && (!waiting || Boolean($('#detail').open && $('#detail .records-loading')));
    // The trail belongs to the view that asked for the records, even though they arrive later.
    const nav = navigating, later = fn => { navigating = nav; try { fn(); } finally { navigating = false; } };
    if (waiting) showDialog('Registros oficiais', '<p class="records-note records-loading" role="status">Carregando registros oficiais…</p>');
    let lists;
    try { lists = await Promise.all(people.map(loadRecords)); }
    catch { if (stillWanted()) later(() => showDialog('Registros oficiais', '<p class="records-note" role="alert">Registros indisponíveis agora. Nenhum valor foi estimado.</p>')); return; }
    if (stillWanted()) later(() => render(lists));
  }
  function recordTable(p, month) {
    rememberList(() => recordTable(p, month));
    return withRecords([p], ([list]) => {
    const items = list.filter(r => inCategory(r) && (month === undefined || r.month === month)).sort(byRecordOrder);
    showDialog(`Registros de ${first(p)}`, `<p class="records-note">${month === undefined ? span() : `${monthNames[month]} ${state.year}`} • ${state.category === 'Todas' ? 'Todas as categorias' : `${escape(label(state.category))} (Nome na fonte: ${escape(state.category)})`} • ${items.length} registros oficiais.</p><div class="calculation-result">${money(sum(items))}<small>Soma exata dos registros abaixo</small></div><div class="action-row"><button class="outline-button" data-action="download" data-id="${p.id}" ${month === undefined ? '' : `data-month="${month}"`}>Baixar CSV</button>${dialogTrail.length ? '' : `<button class="outline-button" data-action="evidence" data-id="${p.id}" data-kind="gastos">Voltar ao cálculo</button>`}</div>${recordListHTML(`Registros de ${escape(p.name)}`, items.map(r => recordRow(p, r)), sum(items))}${sourceNote()}`);
    $('#detail').classList.add('records-wide');
    });
  }
  function recordDetail(p, id) {
    return withRecords([p], ([list]) => {
    const rec = list.find(x => x.id === id); if (!rec) { showDialog('Registros oficiais', '<p class="records-note" role="alert">Registro não encontrado nesta versão. Nenhum valor foi estimado.</p>'); return; }
    const r = rec.raw, api = r.origin === 'api';
    // The Câmara records a restitution on a R$ 0 row next to the full debit of the same document; both rows show it.
    const documentKnown = !['', '0', 'Não informado', '[CPF omitido]'].includes(r.documentId);
    const returned = r.restitutionCents ?? (documentKnown ? list.find(x => x.raw !== r && x.raw.month === r.month && x.raw.documentId === r.documentId && x.raw.restitutionCents)?.raw.restitutionCents : undefined);
    const gapNote = r.financialBasis === 'unexplained-document-gap';
    showDialog('O registro por trás do valor', `<p class="records-note">${escape(p.name)} · ${months[r.month - 1]} / ${escape(r.year)}</p><h3>${escape(r.supplierLabel ?? r.supplier)}</h3>${r.supplierLabel ? `<p class="context">Nome na fonte: ${escape(r.supplier)}</p>` : ''}<p>${escape(label(r.category))}</p><p class="context">Nome na fonte: ${escape(r.category)}</p>${r.origin ? `<p class="context">Fonte: ${originLabel(r)}</p>` : ''}${r.duplicateFlag ? '<p class="context" data-duplicate="possible">Possível duplicidade: a fonte traz outro lançamento com o mesmo documento e valor. Somamos todos, como a Câmara.</p>' : ''}${returned ? `<p class="context" data-restitution><b>${money(returned)} devolvidos à Câmara</b> neste documento, segundo o arquivo da Câmara. A devolução vem em um lançamento de R$ 0,00 do mesmo documento; os valores líquidos são somados como publicados, sem descontar a devolução.</p>` : ''}${gapNote ? `<p class="context" data-clareia-note><b>Aviso do Clareia:</b> faltam ${money(r.documentGapCents)} para os lançamentos deste documento fecharem com o valor do documento menos a glosa, e os dados da Câmara não explicam a diferença. Publicamos o valor líquido como está na Câmara, sem recálculo.</p>` : ''}${r.documentCents !== null && r.disallowedCents !== null && r.documentCents - r.disallowedCents === r.cents ? `<div class="formula"><span>Documento <b>${money(r.documentCents)}</b></span><span>− Glosa <b>${money(r.disallowedCents)}</b></span><span>= Líquido <b>${money(r.cents)}</b></span></div>` : `<div class="formula" data-equation="none"><span>Valor do documento <b>${money(r.documentCents)}</b></span><span>Glosa <b>${money(r.disallowedCents)}</b></span><span>Valor líquido <b>${money(r.cents)}</b></span></div>${r.sourceCents !== undefined || gapNote ? '' : `<p class="context">${r.documentCents !== null && r.disallowedCents !== null ? 'Na fonte, documento − glosa não fecha com o líquido.' : 'A fonte não informa todos os campos da conta documento − glosa.'} O valor líquido é o publicado pela Câmara, sem recálculo.${r.cents < 0 ? ' Valor negativo: ajuste registrado na origem.' : ''}</p>`}`}${r.sourceCents !== undefined ? `<p class="context">Sinal corrigido conforme a página da Câmara (valor na fonte: ${money(r.sourceCents)})</p>` : ''}<p>${docLabel(r)} · número ${escape(r.documentNumber)}<br>${noDocument(r) ? '<span class="context">Cobrança interna de telefonia da Câmara. O "0" é o identificador de documento publicado na fonte, não um valor: o valor do lançamento é o líquido acima.</span><br>' : ''}Emissão informada: ${day(r.date)}</p><div class="action-row">${safeUrl(r.source.url) ? `<a class="outline-button primary" href="${escape(r.source.url)}" target="_blank" rel="noopener noreferrer">${api ? 'Abrir consulta oficial da API' : 'Baixar arquivo oficial'} ↗︎</a>` : ''}${safeUrl(r.receipt) ? `<a class="outline-button" href="${escape(r.receipt)}" target="_blank" rel="noopener noreferrer">Comprovante informado ↗︎</a>` : `<span class="context">${r.supplier === 'Nome não exibido pelo Clareia' || r.supplier === 'Fornecedor pessoa física' ? 'Comprovante não exibido pelo Clareia.' : 'Comprovante não informado na fonte.'}</span>`}</div><p class="context">O link do comprovante foi informado pela Câmara; sua disponibilidade e autenticidade não foram auditadas pelo Clareia.</p><details><summary>Rastreabilidade deste item</summary><dl class="trace"><dt>Coleta</dt><dd>${date(r.source.fetchedAt)} (Brasília)</dd><dt>${api ? 'Posição na página da API (base zero)' : 'Posição no CSV, sem cabeçalho (base zero)'}</dt><dd>${escape(r.source.row)}</dd>${r.source.sha256 ? `<dt>${api ? 'SHA-256 da página preservada' : 'SHA-256 do CSV preservado'}</dt><dd><code>${escape(r.source.sha256)}</code></dd>` : ''}<dt>ID desta ocorrência</dt><dd><code>${escape(r.id)}</code></dd></dl></details><button class="text-button" data-action="back-to-list" data-id="${p.id}" data-record="${escape(id)}">← Voltar aos registros</button>`);
    });
  }
  function socialLinks(p) {
    const links = p.social.filter(l => safeUrl(l.url));
    return links.length ? `<div class="social-links">${links.map(l => `<a href="${escape(l.url)}" data-network="${escape(l.network.toLowerCase())}" target="_blank" rel="noopener noreferrer" aria-label="${escape(l.network)} de ${escape(p.name)}" title="${escape(l.network)}">${icon(l.network)}</a>`).join('')}<small class="context">Redes informadas pelo(a) deputado(a) à Câmara</small></div>` : '';
  }
  function provisionalSection() {
    if (!D.provisional?.length) return '';
    return `<section class="detail-section provisional-section"><h3>Meses provisórios</h3><ul class="provisional-list">${D.provisional.map(i => `<li><strong>${months[i]}</strong>: provisório</li>`).join('')}</ul><p class="context">${escape(D.provisionalNote)}.</p></section>`;
  }
  let patrimonyPromise;
  function patrimonySection() {
    return D.patrimonyVersion ? '<section class="detail-section" id="profile-patrimony"><h3>Patrimônio declarado ao TSE</h3><p class="records-note" role="status">Carregando…</p></section>' : '';
  }
  function loadPatrimony() {
    patrimonyPromise ??= fetch(`${D.sharedBase}/patrimonio.json`).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (data.schema !== 'clareia.patrimonio-site.v1' || data.version !== D.patrimonyVersion || !Array.isArray(data.elections) || !data.elections.length || !isPlainObj(data.deputies)) throw new Error();
      return data;
    }).catch(error => { patrimonyPromise = null; throw error; });
    return patrimonyPromise;
  }
  function patrimonyDeclarations(data, officialId) {
    const rows = data.deputies[officialId] ?? [];
    const missing = {
      'sem-bens-publicados': 'Candidatura localizada, sem bens publicados nessa captura.',
      retido: 'Declaração em revisão.',
    };
    const linkedYears = new Map(rows.map(row => [row.year, row]));
    const linked = [], unlinked = [];
    for (const {year, declared, deputies, source} of data.elections) {
      if (!Number.isInteger(year) || year < 2006 || year > 9999 || source !== `https://dadosabertos.tse.jus.br/dataset/candidatos-${year}` || !Number.isSafeInteger(declared) || !Number.isSafeInteger(deputies)) throw new Error();
      const row = linkedYears.get(year);
      const detail = row?.status === 'declarado' && Number.isSafeInteger(row.totalCents) && row.totalCents >= 0 && Number.isSafeInteger(row.items) && row.items > 0
        ? `<strong>${money(row.totalCents)}</strong><span>${number(row.items)} ${row.items === 1 ? 'bem declarado' : 'bens declarados'}</span>`
        : escape(missing[row?.status] ?? 'Sem candidatura vinculada com segurança.');
      (row ? linked : unlinked).push(`<div><dt>Eleição de ${year}</dt><dd class="patrimony-value">${detail}</dd><dd class="context"><a href="${escape(source)}" target="_blank" rel="noopener noreferrer">Fonte TSE ↗︎</a> · ${number(declared)} de ${number(deputies)} deputados com total disponível nesta versão</dd></div>`);
    }
    const visible = linked.length ? `<dl class="patrimony-list">${linked.join('')}</dl>` : '<p class="records-note">Sem candidatura vinculada com segurança nas eleições deste recorte.</p>';
    const hidden = unlinked.length ? `<details class="patrimony-unlinked"><summary>${number(unlinked.length)} ${unlinked.length === 1 ? 'eleição sem vínculo confirmado' : 'eleições sem vínculo confirmado'}</summary><dl class="patrimony-list">${unlinked.join('')}</dl></details>` : '';
    return `${visible}${hidden}<p class="context">Fonte consultada em ${escape(date(data.collectedAt))} (Brasília).</p>`;
  }
  async function hydratePatrimony(officialId) {
    const slot = $('#profile-patrimony');
    if (!slot) return;
    try {
      const data = await loadPatrimony();
      if (slot.isConnected) slot.innerHTML = `<h3>Patrimônio declarado ao TSE</h3><p class="context">Valores informados nas candidaturas a deputado federal, em reais da época.</p>${patrimonyDeclarations(data, officialId)}`;
    } catch {
      if (slot.isConnected) slot.innerHTML = '<h3>Patrimônio declarado ao TSE</h3><p class="records-note">Declarações indisponíveis no momento.</p>';
    }
  }
  let attendancePromise;
  const attendanceState = { status: 'idle', data: null };
  const attendanceTitle = () => `Presença no plenário · ${escape(D.year)}`;
  function loadAttendance() {
    attendancePromise ??= fetch(`${base}/presenca.json`).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (data.schema !== 'clareia.site-attendance.v1' || data.reportSha256 !== D.attendanceVersion || String(data.year) !== D.year || !Array.isArray(data.labels) || data.labels.length !== 6 || !isPlainObj(data.people)) throw new Error();
      return data;
    }).catch(error => { attendancePromise = null; throw error; });
    return attendancePromise;
  }
  function attendanceSection() {
    return D.attendanceVersion ? `<section class="detail-section" id="profile-attendance"><h3>${attendanceTitle()}</h3><p class="records-note" role="status">Carregando…</p></section>` : '';
  }
  // The Câmara's own table, label by label: nothing is recalculated, and a deputy without data never reads as zero.
  async function hydrateAttendance(officialId) {
    const slot = $('#profile-attendance'), stat = $('#profile-attendance-stat');
    if (!slot) return;
    const head = `<h3>${attendanceTitle()}</h3>`;
    try {
      const data = await loadAttendance(), own = data.people[officialId];
      if (!slot.isConnected) return;
      if (!own) { slot.remove(); stat.remove(); return; }
      // Hidden until the file answers, so the row never shows a number the Câmara did not give.
      const days = n => `${number(n)} ${n === 1 ? 'dia' : 'dias'}`, t = own.totals;
      stat.innerHTML = `<span>Faltas não justificadas no plenário</span><strong>${own.held ? 'em revisão' : own.noData ? 'sem dado da Câmara' : `${days(t[5][0])}<small>${number(t[4][0])} ${t[4][0] === 1 ? 'justificada' : 'justificadas'} · de ${days(t[2][0])} com sessão</small>`}</strong>`;
      stat.hidden = false;
      const source = typeof own.url === 'string' && own.url.startsWith('https://www.camara.leg.br/') ? `<p class="context"><a href="${escape(own.url)}" target="_blank" rel="noopener noreferrer">Fonte: Câmara dos Deputados ↗︎</a></p>` : '';
      slot.innerHTML = head + (own.held ? '<p class="records-note">Em revisão.</p>'
        : own.noData ? `<p class="records-note">A Câmara não tem dado de presença para ${escape(D.year)}.</p>${source}`
          : `<table class="data-table attendance-table"><thead><tr><th>Quadro da Câmara</th><th>Total</th><th>%</th></tr></thead><tbody>${own.totals.map(([count, percent], i) => `<tr><td>${escape(data.labels[i])}</td><td>${number(count)}</td><td>${escape(percent)}</td></tr>`).join('')}</tbody></table><p class="context">Números da Câmara (Ato da Mesa 191/2017), só sessões deliberativas do plenário, no período de exercício do mandato.</p>${source}`);
    } catch {
      if (slot.isConnected) slot.innerHTML = `${head}<p class="records-note">Presença indisponível no momento.</p>`;
    }
  }
  function attendanceRanking() {
    const open = '<div class="attendance-ranking" id="attendance-ranking">';
    if (attendanceState.status === 'idle') {
      attendanceState.status = 'loading';
      loadAttendance().then(data => { attendanceState.data = data; attendanceState.status = 'ready'; }, () => { attendanceState.status = 'error'; }).then(() => { const section = $('#attendance-ranking'); if (section) section.outerHTML = attendanceRanking(); });
    }
    if (attendanceState.status !== 'ready') return `${open}<p class="records-note" role="status"${attendanceState.status === 'error' ? '' : ' data-pending'}>${attendanceState.status === 'error' ? 'Presença indisponível no momento.' : 'Carregando…'}</p></div>`;
    const { rows, noData, held } = ClareiaView.attendanceRanking(all().filter(inUF), attendanceState.data.people), max = Math.max(1, rows[0]?.unjustified ?? 0), days = n => `${number(n)} ${n === 1 ? 'dia' : 'dias'}`, faltas = n => `${number(n)} ${n === 1 ? 'falta' : 'faltas'}`;
    const left = [noData ? `${number(noData)} sem dado da Câmara` : '', held ? `${number(held)} em revisão` : ''].filter(Boolean).join(', ');
    const list = rows.slice(0, state.attendanceLimit).map(({ person: p, unjustified, percent, justified, days: total }, i) => {
      const detail = `sem justificativa (${escape(percent)} de ${days(total)} com sessão) · ${faltas(justified)} ${justified === 1 ? 'justificada' : 'justificadas'}`, who = [cardContext(p), p.exerciseNote].filter(Boolean).join(' · ');
      return `<li><button class="attendance-row" data-action="profile" data-id="${p.id}" aria-label="${escape(p.name)}, ${faltas(unjustified)} ${detail}${p.exerciseNote ? `, ${escape(p.exerciseNote)}` : ''}: abrir perfil"><span class="attendance-rank">${String(rows.findIndex(r => r.unjustified === unjustified) + 1).padStart(2, '0')}</span>${avatar(p)}<span class="attendance-who"><b>${escape(p.name)}</b><small>${escape(who)}</small></span><span class="track"><i style="width:${unjustified / max * 100}%"></i></span><span class="attendance-value">${faltas(unjustified)}<small>${detail}</small></span></button></li>`;
    }).join('');
    const filter = state.uf === 'Brasil' ? '' : `<p class="attendance-filter"><span>Filtro: <b>${UF[state.uf][0]} (${state.uf})</b></span><button type="button" class="outline-button" data-action="attendance-all">Ver o Brasil todo</button></p>`;
    return `${open}${filter}<p class="attendance-context">Números da Câmara (Ato da Mesa 191/2017), no período de exercício do mandato de cada deputado; o Clareia não recalcula o percentual nem julga a justificativa.</p>${rows.length ? `<ol class="attendance-list">${list}</ol>` : '<p class="records-note">Nenhum deputado com quadro de presença publicado neste recorte.</p>'}${listMore(rows.length, state.attendanceLimit, BAR_STEP, 'attendance', 'deputados')}${left ? `<p class="context attendance-left">Fora do ranking: ${left}.</p>` : ''}</div>`;
  }
  function profile(id, { focusAmendments = false, routeHeading = false } = {}) {
    const p = person(id);
    const route = { url: withYear(deputyPath(p)), title: deputyTitle(p), deputyProfile: true, routeHeading, render: () => profile(id, { focusAmendments, routeHeading }) };
    const run = ++amendmentsProfileRun;
    const heading = routeHeading ? 'h1' : 'h3';
    showDialog('Perfil do representante', `<div class="profile-head">${avatar(p, false, 'lg')}<div><${heading}>${escape(p.name)}</${heading}><p class="context">Deputado(a) federal • ${contextHtml(p)}</p>${socialLinks(p)}${window.Clareia.profileFollowButton?.(p) ?? ''}</div></div>` +
      `<div class="profile-stats"><button class="profile-stat" data-action="evidence" data-id="${id}" data-kind="gastos"><span>${state.metric === 'mensal' ? 'Despesa média / mês' : 'Despesas no recorte'}</span><strong>${p.noExercise ? `Sem exercício confirmado em ${state.year}` : p.heldMonths?.length && !p.cells.length ? 'Em revisão' : `${money(value(p, 'gastos'))} ↗︎`}</strong>${(!p.noExercise || p.exerciseReviewMonths?.length) && exclusionNote(p) ? `<small class="held-note">${escape(exclusionNote(p))}</small>` : ''}</button><button class="profile-stat" data-action="evidence" data-id="${id}" data-kind="projetos"><span>Projetos apresentados</span><strong>${p.projects === null ? pending : number(p.projects)}</strong></button>${D.attendanceVersion ? '<button class="profile-stat" id="profile-attendance-stat" data-action="attendance-jump" hidden></button>' : ''}</div>` +
      `<div class="profile-actions-secondary profile-share"><button class="outline-button" data-action="copy-link" data-id="${id}">${icon('share')}<span>Compartilhar</span></button>${D.shareImages ? `<button class="outline-button" data-action="share-image" data-id="${id}">Baixar imagem</button>` : ''}</div>`, true, route);
    afterProfilePaint((body, active) => {
      const render = () => {
        if (!active()) return;
        const peer = comparable(p) ? byTotal().find(other => other.id !== id) : null;
        body.insertAdjacentHTML('beforeend',
          `<details class="profile-details"><summary>Detalhes do cadastro</summary>${p.party ? `<p class="context">${p.partyNote ? 'Partido sem confirmação mês a mês, dos eventos da legislatura (ver nota); UF' : window.ClareiaData.coverageApproved ? 'Partido por competência, conforme a cobertura aprovada; UF' : 'Partido atual e UF'} conforme o cadastro da Câmara consultado em ${date(p.profileFetchedAt)}.</p>` : ''}<p class="context">ID Câmara ${escape(p.officialId)}</p><p class="context">${D.coverage.length} meses publicados nesta versão (${span()})</p><p class="context cutoff">${cutoff()}</p></details>` +
          `${p.noExercise || p.heldMonths?.length && !p.cells.length ? '' : categoryBreakdown(p)}${provisionalSection()}${attendanceSection()}${patrimonySection()}<section class="detail-section amendments-section" id="profile-amendments" data-amendments-run="${run}"><h3>Emendas</h3><p class="records-note" role="status">Carregando…</p></section>${peer ? `<div class="editorial-follow-up"><span>Continue investigando</span><button data-p-ask="${escape(`Compare ${p.name} e ${peer.name}`)}">Como ${escape(first(p))} se compara a ${escape(first(peer))}? →</button></div>` : ''}<div class="action-row profile-actions">${peer ? `<button class="outline-button primary" data-action="profile-compare" data-id="${id}">Comparar com ${escape(first(peer))}</button>` : `<button class="outline-button primary" data-action="records" data-id="${id}">Abrir registros</button>`}${peer ? `<div class="profile-actions-secondary"><button class="outline-button" data-action="records" data-id="${id}">Abrir registros</button></div>` : ''}${safeUrl(p.sourceUrl) ? `<a class="profile-source-link" href="${escape(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">Cadastro na Câmara ${icon('external')}</a>` : ''}</div>${profileSubscribe}${sourceNote()}`);
        if (focusAmendments) $('#profile-amendments')?.scrollIntoView?.({ block: 'start' });
        hydrateProfileAmendments(p, run);
        void hydratePatrimony(p.officialId);
        void hydrateAttendance(p.officialId);
      };
      if (D.suppliersLoaded()) render();
      else D.loadSuppliers().then(render, render);
    });
  }

  function methodologyBody() {
    const v = index.validation, audit = index.audit, P = window.ClareiaPages;
    const auditLine = audit ? ` Releitura independente do arquivo anual: <b>${audit.status === 'passed' ? 'sem divergências' : 'divergência encontrada'}</b> (${number(audit.selected)} linhas, ${audit.groupsCompared !== undefined ? `${number(audit.groupsCompared)} grupos pessoa/mês/categoria` : `${number(audit.competences)} competências deputado/mês`}, ${date(audit.checkedAt)}).` : '';
    return `${P.pages.metodologia.somamos(union())}${P.pages.metodologia.sinalInvertido(v.sourceSignRestore)}${P.pages.metodologia.conferimos(auditLine)}<p>Em “Menos gastos”, só entram deputados que exerceram o mandato em todos os meses do período, com exercício confirmado nas fontes oficiais. Quem ficou poucos meses no cargo, como suplentes, gasta menos por estar menos tempo, não por economizar.</p>${P.pages.metodologia.senado}${window.ClareiaData.billsApproved ? `<h3>Projetos aprovados</h3><p>Contamos PL, PLP e PEC apresentados em ${billsPeriod()} em que o deputado aparece como proponente na lista de autores da Câmara e cuja norma (lei ordinária, lei complementar ou emenda constitucional) foi identificada no despacho oficial. Coautoria não conta. Projetos com a situação 'Transformado em Norma Jurídica' sem norma identificável, ou retidos para revisão, ficam fora, e por isso a contagem pode ficar abaixo do total real. Deputados sem proposições coletadas não entram no ranking.</p>` : ''}${D.patrimonyVersion ? P.pages.metodologia.patrimonio : ''}${ceilingMethod()}${P.pages.metodologia.anos(D.years, D.defaultYear, yearsCollecting())}${P.pages.metodologia.naoConcluimos}<h3>Limites desta versão</h3><ul>${v.limitations.map(l => `<li>${escape(l)}</li>`).join('')}</ul>${P.pages.metodologia.privacidade}<h3>Versão</h3><dl class="trace"><dt>Identificador</dt><dd><code class="hash" tabindex="0" title="${escape(index.snapshotId)}">${escape(index.snapshotId)}</code></dd><dt>Métrica</dt><dd><code>${escape(index.metric)}</code></dd><dt>Coleta</dt><dd>${date(index.collectedAt)} (Brasília)</dd><dt>Publicação</dt><dd>${date(index.publishedAt)} (Brasília)</dd></dl><p><a href="https://dadosabertos.camara.leg.br/howtouse/2023-12-26-dados-ceap.html" target="_blank" rel="noopener noreferrer">Dicionário oficial da CEAP ↗︎</a> · <a href="https://dadosabertos.camara.leg.br/swagger/api.html" target="_blank" rel="noopener noreferrer">Documentação da API ↗︎</a></p>`;
  }
  function auditTiles() {
    const a = index.audit;
    if (!a) return '';
    const unit = a.groupsCompared !== undefined ? ['grupos pessoa/mês/categoria', a.groupsCompared] : ['competências deputado/mês', a.competences];
    return `<div class="doc-stats"><div class="p-panel doc-stat"><strong>${number(a.selected)}</strong><span>linhas conferidas na releitura independente</span></div><div class="p-panel doc-stat"><strong>${number(unit[1])}</strong><span>${unit[0]}</span></div><div class="p-panel doc-stat"><strong>${a.status === 'passed' ? '0' : '!'}</strong><span>${a.status === 'passed' ? 'divergências' : 'divergência encontrada'}</span></div></div>`;
  }
  function methodology() {
    showDialog('Fontes e metodologia', `<div class="text-content"><p class="records-note"><a href="/metodologia">Abrir a página Metodologia →</a></p>${methodologyBody()}</div>`);
  }
  async function renderPage(name) {
    const P = window.ClareiaPages;
    document.body.dataset.model = model;
    $('#app').innerHTML = `<div class="site">${header()}<main id="main" class="text-page"><p class="p-small">Carregando…</p></main><footer class="footer"></footer></div>`;
    const main = $('#main');
    document.title = P.pages[name].title;
    if (name === 'sobre') main.innerHTML = P.pages.sobre.body();
    else if (name === 'apoie') { main.innerHTML = P.pages.apoie.body(); P.spy(); }
    else if (name === 'dados-abertos') {
      let manifest = null;
      try { const r = await fetch(`${base}/dados-abertos.json`); if (r.ok) manifest = await r.json(); } catch {}
      main.innerHTML = P.pages['dados-abertos'].body(manifest, base, { folderId: D.sharedBase.split('/').pop(), year: D.year, partialLabel: D.partialLabel, others: D.years.filter(y => String(y.year) !== D.year).map(y => ({ year: String(y.year), partial: y.partial})) });
      P.spy();
    }
    else if (name === 'metodologia') { const s = P.sections(`${auditTiles()}${methodologyBody()}`); main.innerHTML = P.layout('metodologia', 'Metodologia', 'Metodologia', 'Como somamos as despesas, o que conferimos e o que ainda não concluímos.', s.html, s.toc); P.spy(); }
    else {
      let list = [];
      try { const r = await fetch('/corrections.json'); if (!r.ok) throw new Error(); list = await r.json(); }
      catch { main.innerHTML = P.layout('correcoes', 'Correções', 'Correções', 'Como pedir a correção de um dado e o registro público do que foi corrigido.', '<p>Não foi possível carregar o registro de correções. Nenhum valor foi alterado.</p>'); return; }
      main.innerHTML = P.pages.correcoes.body(list, P.CONTACT_EMAIL);
    }
    P.reveal();
  }
  function toast(text) { const el = $('#toast'); el.textContent = text; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2800); }
  const publicationId = () => D.sharedBase.split('/').pop();
  async function shareLink() {
    syncURL();
    const shared = new URL(location.href); shared.searchParams.set('v', publicationId());
    try { if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(shared.href); toast('Link com a investigação e os filtros copiado.'); }
    catch { showDialog('Compartilhar investigação', `<div class="manual-share"><p>Copie este link. Os filtros e a pergunta serão preservados.</p><label for="share-link">Link da consulta</label><input id="share-link" readonly value="${escape(shared.href)}"></div>`); $('#share-link').select(); }
  }
  let searchRun = 0, searchOptions = [], activeSearchOption = -1, billSearchPromise;
  function closeSuggestions(keepExamples = false) {
    searchRun++;
    const input = $('#query'), list = $('#suggestions'), examples = $('#search-examples');
    if (list) list.hidden = true;
    if (examples && !keepExamples) examples.hidden = true;
    input?.setAttribute('aria-expanded', 'false');
    if (activeSearchOption >= 0) input?.removeAttribute('aria-activedescendant');
    searchOptions = [];
    activeSearchOption = -1;
  }
  function updateSuggestions(input) {
    closeSuggestions();
    const run = searchRun, query = input.value.trim(), list = $('#suggestions');
    const party = matchParty(query);
    const partyOption = party && { kind: 'partido', id: party[1].slug, label: `Partido: ${party[0]} (${party[1].name})` };
    $('#search-examples').hidden = Boolean(query);
    $('.editorial-search-examples').hidden = Boolean(query);
    const groups = {
      Deputados: all().map(p => ({ kind: 'deputado', id: p.id, label: p.name })),
      Senadores: [],
      Partidos: [...new Set(all().map(p => p.party).filter(id => id && id !== party?.[0]))].map(id => ({ kind: 'party', id, label: id })),
      Estados: Object.entries(UF).map(([id, [name]]) => ({ kind: 'uf', id, label: `${name} · ${id}` })),
      Projetos: [],
      Votações: []
    };
    function render() {
      if (!query || run !== searchRun || document.activeElement !== input) return;
      const selected = searchOptions[activeSearchOption];
      const results = window.ClareiaSearch.match(query, groups);
      if (partyOption) {
        const group = results.findIndex(({ label }) => label === 'Partidos');
        const items = group < 0 ? [] : results.splice(group, 1)[0].items;
        results.unshift({ label: 'Partidos', items: [partyOption, ...items] });
      }
      searchOptions = results.flatMap(group => group.items);
      activeSearchOption = searchOptions.indexOf(selected);
      let i = 0;
      list.innerHTML = results.map(({ label, items }) => `<div role="group" aria-label="${escape(label)}"><p aria-hidden="true">${escape(label)}</p>${items.map(item => {
        const attrs = `id="search-option-${i}" role="option" aria-selected="${i++ === activeSearchOption}"`;
        return item.kind === 'bill'
          ? `<a ${attrs} href="https://www.camara.leg.br/propostas-legislativas/${encodeURIComponent(item.id)}" target="_blank" rel="noopener" tabindex="-1">${escape(item.label)}</a>`
          : item.kind === 'partido'
          ? `<a ${attrs} href="${escape(withYear(partyPath(item.id)))}" tabindex="-1">${escape(item.label)}</a>`
          : `<div ${attrs}>${escape(item.label)}</div>`;
      }).join('')}</div>`).join('');
      if (activeSearchOption >= 0) input.setAttribute('aria-activedescendant', `search-option-${activeSearchOption}`);
      else input.removeAttribute('aria-activedescendant');
      list.hidden = !searchOptions.length;
      input.setAttribute('aria-expanded', String(!list.hidden));
    }
    render();
    // All years at once, so Enter never takes an older year just because its file arrived first.
    if (D.senators) senatorsByYear().then(years => {
      if (run !== searchRun) return;
      groups.Senadores = years.flatMap(({ year, senators }) => senators.map(s => ({ kind: 'senador', id: s.senatorId, ano: year, url: senatorUrl(s), name: s.name.trim(), label: `${s.name.trim()} · ${year}` })));
      render();
    }, () => {});
    loadVotesIndex().then(({ votes }) => {
      if (run !== searchRun) return;
      groups.Votações = votes.filter(v => isSafeVoteId(v?.id) && String(v.date).slice(0, 4) === state.year)
        .map(v => ({ kind: 'votacao', id: v.id, label: voteTitle(v) || v.id, text: `${voteTitle(v)} ${v.description ?? ''} ${v.id}` }));
      render();
    }, () => {});
    if (D.billsApproved) {
      billSearchPromise ??= fetch(`${D.sharedBase}/busca-projetos.json`)
        .then(r => { if (!r.ok) throw new Error(); return r.json(); })
        .then(bills => bills.filter(([, , , year]) => String(year) === state.year)
          .map(([id, type, number, year]) => ({ kind: 'bill', id, label: `${type} ${number}/${year}` })))
        .catch(error => { billSearchPromise = null; throw error; });
      billSearchPromise.then(items => { groups.Projetos = items; render(); }, () => {});
    }
  }
  function selectSuggestion(option) {
    const item = searchOptions[Number(option.id.slice('search-option-'.length))];
    if (!item) return;
    if (item.kind === 'deputado') { deputySearchProfile(item.id); return; }
    if (item.kind === 'partido') { navigateParty(item.id); return; }
    closeSuggestions();
    if (item.kind === 'senador') openView(() => openSenatorRoute({ type: 'senador', id: item.id }, item.url, item.ano));
    if (item.kind === 'votacao') openView(() => openVoteRoute({ type: 'votacao', id: item.id }, `/votacao/${item.id}`));
    if (item.kind === 'uf' || item.kind === 'party') {
      window.Clareia.directorySelection = item;
      window.Clareia.filterDirectory?.();
    }
  }
  function exportCSV(id, month) {
    const p = person(id), whole = month === undefined && state.category === 'Todas';
    const save = (href, n) => { const a = document.createElement('a'); a.href = href; a.download = `clareia-${index.snapshotId.slice(0, 12)}-${p.officialId}${month === undefined ? '' : '-' + (month + 1)}.csv`; a.click(); toast(`CSV com ${n} registros oficiais preparado.`); };
    if (whole) { save(`${base}/deputados/${p.officialId}/despesas.csv`, count(p.cells)); return; }
    const keep = r => inCategory(r) && (month === undefined || month === r.month);
    loadRecords(p).then(list => { const items = list.filter(keep), href = URL.createObjectURL(new Blob([ClareiaView.csv(items.map(r => r.raw))], { type: 'text/csv;charset=utf-8' })); save(href, items.length); setTimeout(() => URL.revokeObjectURL(href), 1000); }, () => toast('Registros indisponíveis agora. Nenhum valor foi estimado.'));
  }
  // Resolves once the browser has gone back to the page entry, so callers that change the URL next do not write to the profile's entry.
  function closeDialog() {
    const dialog = $('#detail');
    if (!dialog.open) return Promise.resolve();
    const unwinding = session?.live && session.base === 'beneath';
    const settled = unwinding ? new Promise(resolve => { window.addEventListener('popstate', resolve, { once: true }); setTimeout(resolve, 500); }) : Promise.resolve();
    dialog.close();
    if (dialogTrigger?.isConnected) dialogTrigger.focus({ preventScroll: true });
    return settled;
  }
  async function downloadShareImage(id) {
    try {
      const names = await (await fetch(`${base}/share/index.json`)).json(), name = names[person(id).officialId];
      if (!name) throw new Error('No image');
      const a = document.createElement('a'); a.href = `${base}/share/${name}-square.jpg`; a.download = `clareia-${person(id).officialId}.jpg`; a.click();
      toast('Imagem para compartilhar preparada.');
    } catch { toast('Imagem indisponível agora.'); }
  }
  async function downloadSenatorShareImage(senatorId) {
    try {
      if (!senatorId) throw new Error('No id');
      const res = await fetch('/senadores/share/index.json');
      if (!res.ok) throw new Error('No index');
      const names = await res.json(), name = isPlainObj(names) ? names[senatorId] : null;
      if (typeof name !== 'string' || !/^[A-Za-z0-9._-]+$/.test(name)) throw new Error('No image');
      const a = document.createElement('a'); a.href = `/senadores/share/${name}-square.jpg`; a.download = `clareia-senador-${senatorId}.jpg`; a.click();
      toast('Imagem para compartilhar preparada.');
    } catch { toast('Imagem indisponível agora.'); }
  }
  async function copyProfileLink(id, button) {
    const p = person(id), link = new URL(location.origin + withYear(deputyPath(p))), url = (link.searchParams.set('v', publicationId()), link.href);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: deputyTitle(p), text: `Despesas e atividade de ${p.name} na Câmara, com dados oficiais.`, url }); return; } catch (error) { if (error?.name === 'AbortError') return; } }
    const copied = () => { toast('Link do perfil copiado.'); const label = button.querySelector('span') ?? button, text = label.textContent; label.textContent = 'Link copiado'; setTimeout(() => { if (label.isConnected) label.textContent = text; }, 2000); };
    try { if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(url); copied(); return; } catch { /* falls back to a selectable field */ }
    let box = $('#profile-link-box');
    if (!box) { box = document.createElement('div'); box.id = 'profile-link-box'; box.className = 'manual-share'; box.innerHTML = `<label for="profile-link">Copie o link do perfil</label><input id="profile-link" readonly value="${escape(url)}">`; button.closest('.action-row').after(box); }
    const field = $('#profile-link'); field.focus(); field.select();
    try { if (document.execCommand('copy')) copied(); } catch { /* the selected field is the fallback */ }
  }
  async function copyPixKey(button) {
    const key = $('#pix-key'), label = button.textContent;
    const done = () => { button.textContent = 'Chave copiada'; setTimeout(() => { if (button.isConnected) button.textContent = label; }, 2000); };
    try { if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(key.textContent); done(); return; } catch { /* the selected text is the fallback */ }
    const range = document.createRange(); range.selectNodeContents(key);
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
  }
  document.addEventListener('keydown', event => {
    const tab = event.target.closest?.('[role="tab"][data-tab]');
    if (!tab) return;
    const all = [...tab.parentElement.querySelectorAll('[role="tab"][data-tab]')], i = all.indexOf(tab);
    const to = { ArrowRight: (i + 1) % all.length, ArrowLeft: (i - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    all[to].click();
    document.querySelector(`[role="tab"][data-tab="${all[to].dataset.tab}"]`)?.focus();
  });
  document.addEventListener('click', event => {
    const option = event.target.closest('#suggestions [role="option"]');
    if (option?.id?.startsWith('search-option-')) {
      if (option.tagName === 'A' && searchOptions[Number(option.id.slice('search-option-'.length))]?.kind === 'partido') {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
      }
      selectSuggestion(option);
      return;
    }
    const target = event.target.closest('[data-action],[data-house],[data-tab],[data-metric],[data-question],[data-year]');
    if (!event.target.closest('.search-wrap')) closeSuggestions();
    if (!target) return;
    if (target.tagName === 'A' && ['profile', 'senator-profile', 'votacoes', 'votacao', 'partido', 'methodology'].includes(target.dataset.action)) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
    }
    if (target.tagName === 'A' && !target.href) event.preventDefault();
    if (target.dataset.house) {
      const next = target.dataset.house === 'senado' && D.senators ? 'senado' : 'camara';
      if (next !== state.house) {
        state.house = next;
        state.barLimit = BAR_STEP;
        state.senatorCeilingLimit = BAR_STEP;
        if (next === 'senado') {
          askRun++;
          if (state.answer?.type === 'loading') state.answer = null;
          if (state.tab === 'projetos' || state.tab === 'emendas') state.tab = 'gastos';
          ensureSenatorsLoaded();
        }
        refresh();
      }
      return;
    }
    if (target.dataset.tab) { state.tab = target.dataset.tab; state.barLimit = BAR_STEP; state.senatorCeilingLimit = BAR_STEP; if (state.house === 'senado') state.senatorFeatured = null; else if (state.tab === 'gastos' || state.tab === 'menos') state.featured = featureTop()[0]?.id ?? state.featured; if (state.house === 'camara' && state.tab === 'emendas') ensureAmendmentsIndex(); refresh(); return; }
    if (target.dataset.metric) { state.metric = target.dataset.metric; if (state.house === 'senado') state.senatorFeatured = null; else if (state.tab === 'gastos' || state.tab === 'menos') state.featured = featureTop()[0]?.id ?? state.featured; refresh(); return; }
    if (target.dataset.question) { closeSuggestions(); ask(target.dataset.question); return; }
    if (target.dataset.year) { switchYear(target.dataset.year); return; }
    const id = target.dataset.id, action = target.dataset.action;
    if (action === 'close') closeDialog();
    else if (action === 'feature') feature(id);
    else if (action === 'attendance-jump') $('#profile-attendance')?.scrollIntoView({ block: 'start' });
    else if (action === 'evidence') openView(() => evidence(id, { kind: target.dataset.kind }));
    else if (action === 'dialog-back') goBack();
    else if (action === 'answer-evidence' && state.answer?.ids?.length) evidence(state.answer.ids[0], { kind: state.answer.kind, compare: state.answer.type === 'compare' ? state.answer.ids[1] : null });
    else if (action === 'bars-more' || action === 'bars-less') { const before = state.barLimit; state.barLimit = action === 'bars-more' ? before + BAR_STEP : BAR_STEP; $('#comparison').outerHTML = barSection(); (action === 'bars-more' ? document.querySelectorAll('#bar-chart .bar-row')[before] : document.querySelector('[data-action=bars-more]'))?.focus({ preventScroll: action === 'bars-more' }); }
    else if (action === 'attendance-all') {
      state.uf = 'Brasil'; state.attendanceLimit = BAR_STEP;
      // The question named the state, so it leaves with the filter and a reload keeps the whole country.
      if (ATTENDANCE.test(searchWords(state.query))) { state.query = ''; state.answer = null; $('#query').value = ''; }
      refresh();
      window.Clareia.landOnSection?.('presenca');
      document.querySelector('#attendance-ranking .attendance-row')?.focus({ preventScroll: true });
    }
    else if (action === 'attendance-more' || action === 'attendance-less') { const before = state.attendanceLimit; state.attendanceLimit = action === 'attendance-more' ? before + BAR_STEP : BAR_STEP; $('#attendance-ranking').outerHTML = attendanceRanking(); (action === 'attendance-more' ? document.querySelectorAll('#attendance-ranking .attendance-row')[before] : document.querySelector('[data-action=attendance-more]'))?.focus({ preventScroll: action === 'attendance-more' }); }
    else if (action === 'senator-ceiling-more' || action === 'senator-ceiling-less') { const before = state.senatorCeilingLimit; state.senatorCeilingLimit = action === 'senator-ceiling-more' ? before + BAR_STEP : BAR_STEP; const sec = $('#senator-ceiling'); if (sec && senatorState.data) { sec.outerHTML = senatorCeilingSection(senatorState.data); const row = action === 'senator-ceiling-more' ? document.querySelectorAll('#senator-ceiling .senator-ceiling-row')[before] : null; (action === 'senator-ceiling-more' ? (row?.querySelector('a') || row) : document.querySelector('[data-action=senator-ceiling-more]'))?.focus({ preventScroll: action === 'senator-ceiling-more' }); } }
    else if (action === 'csv-ranking') downloadRankingCsv('ranking');
    else if (action === 'csv-state') downloadRankingCsv('state', target.dataset.uf);
    else if (action === 'records') openView(() => recordTable(person(id)));
    else if (action === 'back-to-list' && session?.live && session.d > 0 && dialogTrail.length) { afterRestore = () => [...document.querySelectorAll('#detail .record-row')].find(tr => tr.dataset.record === target.dataset.record)?.querySelector('button')?.focus(); history.back(); }
    else if (action === 'back-to-list') { const previous = dialogTrail.pop(); if (previous) dialogView = previous; navigating = Boolean(previous); try { backToList(id, target.dataset.record); } finally { navigating = false; } }
    else if (action === 'record') openView(() => recordDetail(person(id), target.dataset.record));
    else if (action === 'month') openView(() => recordTable(person(id), Number(target.dataset.month)));
    else if (action === 'profile') D.loadSuppliers().then(() => openView(() => profile(id)), () => {});
    else if (action === 'senator-profile') {
      const s = senatorState.data?.senators.find(x => String(x.senatorId) === String(target.dataset.senatorId) && senatorNamed(x));
      if (s) openView(() => senatorProfile(s, senatorState.data));
    }
    else if (action === 'votacoes') openView(() => openVotesIndexRoute('/votacoes'));
    else if (action === 'votacao') openView(() => openVoteRoute({ type: 'votacao', id: target.dataset.voteId || null }, `/votacao/${target.dataset.voteId || ''}`));
    else if (action === 'partido') navigateParty(target.dataset.slug);
    else if (action === 'toggle-clamp') {
      const text = document.getElementById(target.getAttribute('aria-controls')), open = target.getAttribute('aria-expanded') === 'true';
      text.classList.toggle('is-clamped', open);
      target.setAttribute('aria-expanded', String(!open));
      target.textContent = open ? 'Ler mais' : 'Ler menos';
    }
    else if (action === 'toggle-party') {
      const expanded = target.getAttribute('aria-expanded') === 'true';
      target.setAttribute('aria-expanded', String(!expanded));
      const panel = document.getElementById(target.getAttribute('aria-controls'));
      if (panel) panel.hidden = expanded;
    }
    else if (action === 'copy-senator-link') copySenatorLink(target.dataset.senatorId, target);
    else if (action === 'methodology') target.tagName === 'A' ? openView(methodology) : methodology();
    else if (action === 'focus-search') { if (state.house === 'senado') return; $('#query')?.focus(); $('#query')?.scrollIntoView({ block: 'center' }); }
    else if (action === 'profile-compare') { const peer = byTotal().find(o => o.id !== id); closeDialog().then(() => ask(`Compare ${person(id).name} e ${peer.name}`)); }
    else if (action === 'share') shareLink();
    else if (action === 'copy-link') copyProfileLink(id, target);
    else if (action === 'copy-pix') copyPixKey(target);
    else if (action === 'share-image') downloadShareImage(id);
    else if (action === 'senator-share-image') downloadSenatorShareImage(target.dataset.senatorId);
    else if (action === 'reset') { window.Clareia.pendingView = null; document.dispatchEvent(new CustomEvent('clareia:reset')); state.uf = 'Brasil'; state.category = 'Todas'; state.metric = 'total'; state.tab = 'gastos'; state.query = ''; state.answer = null; $('#query').value = ''; $('#answer-slot').innerHTML = ''; refresh(); $('#query').focus({ preventScroll: true }); closeSuggestions(); toast(`Filtros limpos: Brasil, todas as categorias, valor total.`); }
    else if (action === 'download') exportCSV(id, target.hasAttribute('data-month') ? Number(target.dataset.month) : undefined);
  });
  const carryYear = event => {
    const a = event.target.closest?.('a[href^="/"]');
    if (!a || D.year === D.defaultYear || a.target === '_blank') return;
    const url = new URL(a.href);
    if (!url.searchParams.has('ano') && ['/', '/sobre', '/correcoes', '/metodologia', '/dados-abertos', '/apoie', '/api'].includes(url.pathname)) { url.searchParams.set('ano', D.year); a.href = url.pathname + url.search + url.hash; }
  };
  document.addEventListener('click', carryYear, true);
  document.addEventListener('auxclick', carryYear, true);
  document.addEventListener('error', event => {
    const img = event.target;
    if (!img || img.tagName !== 'IMG') return;
    const picture = img.closest?.('picture');
    if (picture && img.currentSrc.endsWith('.webp') && !img.dataset.jpegRetry) {
      picture.querySelectorAll('source').forEach(source => source.remove());
      img.dataset.jpegRetry = '1';
      img.src = img.getAttribute('src');
      return;
    }
    const wrap = img.closest?.('.photo[data-fallback-name]');
    if (!wrap) return;
    const name = wrap.dataset?.fallbackName || '';
    const span = document.createElement('span');
    span.className = 'initials';
    span.setAttribute('aria-label', `${name}, sem retrato`);
    span.textContent = initialsOf(name);
    wrap.replaceWith(span);
  }, true);
  document.addEventListener('change', event => {
    if (event.target.matches?.('[data-year-select]')) switchYear(event.target.value);
    else if (event.target.matches?.('[data-state-pick]')) { if (Object.hasOwn(UF, event.target.value)) showState(event.target.value); }
    else if (event.target.id === 'ranking-uf') {
      const next = event.target.value;
      state.uf = next === 'Brasil' || Object.hasOwn(UF, next) ? next : 'Brasil';
      if (state.house === 'camara' && (state.tab === 'gastos' || state.tab === 'menos')) state.featured = featureTop()[0]?.id ?? state.featured;
      refresh();
    }
  });
  document.addEventListener('submit', event => { if (event.target.id === 'search-form') { event.preventDefault(); closeSuggestions(); ask($('#query').value); } });
  document.addEventListener('focusin', event => { if (event.target.id === 'query') updateSuggestions(event.target); });
  document.addEventListener('input', event => { if (event.target.id === 'query') updateSuggestions(event.target); });
  document.addEventListener('focusout', event => {
    const staysInside = event.relatedTarget?.closest('.search-wrap');
    if (event.target.id === 'query' || (event.target.closest('.search-wrap') && !staysInside)) closeSuggestions(Boolean(staysInside));
  });
  // Keeps focus in the search on tap, so focusout does not hide the list before the click lands (iOS Safari).
  document.addEventListener('pointerdown', event => { if (event.target.closest('#suggestions [role="option"], #search-examples [data-question]')) event.preventDefault(); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { closeSuggestions(); return; }
    if (event.target.matches('.chart-point') && ['Enter', ' '].includes(event.key)) { event.preventDefault(); event.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    if (event.target.id !== 'query' || event.isComposing || !searchOptions.length) return;
    const input = event.target;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (activeSearchOption < 0 && isQuestion(input.value)) { ask(input.value); return; }
      const index = Math.max(activeSearchOption, 0), item = searchOptions[index];
      if (item.kind === 'partido') { navigateParty(item.id); return; }
      // An exact party query cannot filter the spending ranking. The suggestion still filters the directory on click.
      if (item.kind === 'party' && norm(input.value.trim()) === norm(item.id)) ask(input.value);
      else document.getElementById(`search-option-${index}`).click();
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const previous = input.getAttribute('aria-activedescendant');
      if (previous) document.getElementById(previous).setAttribute('aria-selected', 'false');
      const size = searchOptions.length;
      activeSearchOption = event.key === 'ArrowDown' ? (activeSearchOption + 1) % size : (Math.max(activeSearchOption, 0) + size - 1) % size;
      const option = document.getElementById(`search-option-${activeSearchOption}`);
      input.setAttribute('aria-activedescendant', option.id);
      option.setAttribute('aria-selected', 'true');
      option.scrollIntoView({ block: 'nearest' });
    }
  });
  $('#detail').addEventListener('click', event => { if (event.target === $('#detail')) { const box = event.target.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right) closeDialog(); } });
  $('#detail').addEventListener('close', () => {
    $('#app').classList.remove('direct-profile');
    senatorRouteRun++;
    amendmentsProfileRun++;
    voteRouteRun++;
    dialogTrail = []; dialogView = null;
    if (session?.live) {
      session.live = false;
      if (session.base === 'beneath') history.go(-(session.d + 1)); else { writeHistory('replaceState', null, '/' + homeQuery()); atHome(); pageTitle.value = titles.home; }
    }
    document.title = pageTitle.value;
    const a = document.activeElement; if (dialogTrigger?.isConnected && (!a || a === document.body || $('#detail').contains(a))) dialogTrigger.focus({ preventScroll: true }); });
  let homeMounted = false;
  function mountHome() {
    if (homeMounted) return;
    homeMounted = true;
    const pendingSuppliers = $('.supplier-pending');
    layout();
    if (pendingSuppliers) $('#main').append(pendingSuppliers);
    scopeChip();
    // Measure the underline after the initial layout, and align it again if fonts change.
    requestAnimationFrame(() => setTimeout(() => {
      markTab(false);
      document.fonts?.ready.then(() => markTab(false));
    }, 0));
  }
  const initialRoute = parseRoute(location.pathname);
  const onTextPage = initialRoute?.type === 'page';
  const deferHome = !state.query && ['deputado', 'senador', 'votacoes'].includes(initialRoute?.type);
  if (!onTextPage && !deferHome) mountHome();
  else if (deferHome && !$('#main')) $('#app').insertAdjacentHTML('beforeend', '<main id="main"></main>');
  if (state.house === 'senado') ensureSenatorsLoaded();
  if (state.house === 'camara' && state.tab === 'emendas') ensureAmendmentsIndex();
  window.Clareia = { landedOn, yearSelector, yearCollectingNote, yearQuery, parseRoute, openRoute, deputyPath, senatorPath, pageTitle, setPath, exclusionNote, fewMonths, MIN_MONTHS, listMore, logo, label, context, model, state, all, person, comparable, partialNote, ranking, cells, count, loadRecords, withRecords, sum, money, compact, number, share, shareBase, escape, photo, avatar, icon, ask, evidence, profile, recordTable, recordRow, recordListHTML, byRecordOrder, recordDetail, rememberList, showDialog, closeDialog, methodology, renderPage, mountHome, toast, refresh, scopeChip, sourceBlock, span, pending, approvedText, billsPeriod, byTotal, compareValues, loadVotesIndex, votePollMarkup, mountVotePoll, voteTitle, voteHeadingMarkup, voteContext, voteResult, voteMajorityNote, day, isSafeVoteId, loadPatrimony, patrimonyDeclarations, attendanceRanking, UF,
    get senatorPeriod() { const data = senatorState.data; return senatorState.status === 'ready' ? senatorPeriod(data) || String(data.year) : ''; }
  };
  window.addEventListener('resize', () => markTab(false));
  if (!onTextPage && !deferHome && state.query && state.house === 'camara' && initialRoute?.type !== 'partido') ask(state.query, false, fromURL);
})();
