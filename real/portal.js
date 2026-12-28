(() => {
  'use strict';
  const SNAPSHOT_CHANGES = {
    months: 'novo mês publicado',
    votes: 'novo voto',
    bills: 'novo projeto',
    attendance: 'presença atualizada',
  };
  function diffSnapshot(old, now) {
    if (!old || typeof old !== 'object' || !now || typeof now !== 'object') return [];
    if (old.year !== now.year) return [];
    const changes = [];
    const monthsChanged = Array.isArray(old.months) && Array.isArray(now.months)
      ? now.months.some(m => !old.months.includes(m))
      : (() => {
        const a = Array.isArray(old.months) ? old.months.length : typeof old.months === 'number' ? old.months : null;
        const b = Array.isArray(now.months) ? now.months.length : typeof now.months === 'number' ? now.months : null;
        return a !== null && b !== null && b > a;
      })();
    if (monthsChanged) changes.push('months');
    if (typeof now.votes === 'number' && (old.votes === null ? now.votes > 0 : typeof old.votes === 'number' && now.votes > old.votes)) {
      changes.push('votes');
    }
    if (typeof now.bills === 'number' && (old.bills === null ? now.bills > 0 : typeof old.bills === 'number' && now.bills > old.bills)) {
      changes.push('bills');
    }
    if (typeof now.attendance === 'string' && now.attendance.length > 0 && old.attendance !== now.attendance) {
      changes.push('attendance');
    }
    return changes;
  }
  function newSince(old, now) {
    const none = { months: [], votes: 0, bills: 0, attendance: false };
    if (!old || typeof old !== 'object' || !now || typeof now !== 'object' || old.year !== now.year) return none;
    const oldMonths = Array.isArray(old.months) ? old.months : [];
    const gain = (a, b) => typeof b !== 'number' ? 0 : Math.max(0, b - (typeof a === 'number' ? a : 0));
    return {
      months: Array.isArray(now.months) ? now.months.filter(m => !oldMonths.includes(m)) : [],
      votes: gain(old.votes, now.votes),
      bills: gain(old.bills, now.bills),
      attendance: typeof now.attendance === 'string' && now.attendance.length > 0 && old.attendance !== now.attendance,
    };
  }
  globalThis.ClareiaFollow = { diffSnapshot, newSince, SNAPSHOT_CHANGES };
  // A direct visit lands only after the marked lists have their data: growing after the scroll moves what is on screen.
  function whenSettled(root, run) {
    const pending = () => root.querySelector('[data-pending]');
    if (!pending()) return run();
    const events = ['wheel','touchstart','keydown','pointerdown'];
    let observer, timer;
    const end = land => { observer.disconnect(); clearTimeout(timer); for (const type of events) removeEventListener(type, cancel); if (land) run(); };
    const cancel = () => end(false);
    observer = new MutationObserver(() => { if (!pending()) end(true); });
    observer.observe(root, {subtree:true, childList:true, attributes:true, attributeFilter:['data-pending']});
    timer = setTimeout(() => end(true), 4000);
    for (const type of events) addEventListener(type, cancel, {passive:true});
  }
  globalThis.ClareiaLanding = { whenSettled };
  if (typeof window === 'undefined' || !window.Clareia) return;
  const C = window.Clareia;
  const { compact, money, number, escape: esc, icon } = C;
  const $ = s => document.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const months = window.ClareiaData.monthNames;
  const COVERAGE = window.ClareiaData.coverage;
  const PROVISIONAL = new Set(window.ClareiaData.provisional ?? []);
  const PROVISIONAL_NOTE = window.ClareiaData.provisionalNote ?? '';
  const COVER = COVERAGE.at(-1) + 1;
  const FULL_MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  // Twelve hues far apart in tone and lightness, so neighbouring slices never look alike.
  const PALETTE = ['#1d7a6e','#c2731a','#3b5bdb','#8a4f7d','#5d6470','#7a9a2e','#b5443c','#2f8fb0','#a8741a','#6a4fb3','#9a9a9a','#d4a72c'];
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { C.toast('O navegador não permitiu salvar. A seleção continua disponível nesta visita.'); } };
  const VISIT_KEY = 'clareia-last-visit';
  let storedVisit = null, visitSaved = false;
  const visitNews = new Map(), visitDelta = new Map();
  const D = window.ClareiaData;
  const publishedYears = D.years ?? [];
  const latestYear = publishedYears.length ? Math.max(...publishedYears.map(y => Number(y.year))) : Number(D.year);
  const getJson = url => fetch(url).then(r => { if (!r.ok) { r.body?.cancel(); throw new Error(); } return r.json(); });
  let latestPromise = null;
  const latestYearData = () => latestPromise ??= Promise.all([getJson(`${D.yearBase(latestYear)}/index.json`), getJson(`${D.yearBase(latestYear)}/summary.json`)])
    .then(([index, summary]) => ({ year: latestYear, index, summary, byId: new Map(summary.people.map(p => [String(p.id), p])) }))
    .catch(error => { latestPromise = null; throw error; });
  function snapshotFrom(entry, index, year) {
    const votes = entry.votes ? Object.values(entry.votes).reduce((n, v) => n + v, 0) : null;
    const bills = entry.bills ? entry.bills.proposed + entry.bills.coauthored : null;
    return { year, months: [...index.scope.months], votes, bills, attendance: index.attendance ?? null };
  }
  async function saveVisit() {
    let latest;
    try { latest = await latestYearData(); } catch { return; }
    if (!state.favorites.size && !read(VISIT_KEY, null)) return;
    const people = {};
    for (const id of state.favorites) {
      const p = C.person(id), entry = p && latest.byId.get(String(p.officialId));
      if (entry) people[id] = snapshotFrom(entry, latest.index, latest.year);
    }
    save(VISIT_KEY, { at: new Date().toISOString(), people });
  }
  function forgetVisit(id) {
    const stored = read(VISIT_KEY, null);
    if (stored?.people && Object.hasOwn(stored.people, id)) { delete stored.people[id]; save(VISIT_KEY, stored); }
  }
  async function initVisitNews() {
    storedVisit = read(VISIT_KEY, null);
    visitNews.clear();
    visitDelta.clear();
    const people = storedVisit && typeof storedVisit === 'object' && storedVisit.people && typeof storedVisit.people === 'object' ? storedVisit.people : null;
    if (!people) return true;
    let latest;
    try { latest = await latestYearData(); } catch { return false; }
    for (const id of state.favorites) {
      const p = C.person(id), entry = p && latest.byId.get(String(p.officialId));
      if (!entry) continue;
      const now = snapshotFrom(entry, latest.index, latest.year), old = people[id] ?? null;
      const changes = diffSnapshot(old, now);
      if (changes.length) visitNews.set(id, changes);
      if (old) visitDelta.set(id, newSince(old, now));
    }
    return true;
  }
  function recordVisit() {
    if (visitSaved || C.state.house === 'senado') return;
    visitSaved = true;
    if (state.favorites.size || storedVisit) saveVisit();
  }
  const ROSTER_STEP=12,MAP_STEP=10,TIMELINE_STEP=30;
  const storedFavorites = read('clareia-favorites', []);
  // A saved Senate profile can be shown on the Câmara home without loading the Senate dataset.
  const savedSenators = new Map();
  const favoriteIds = (Array.isArray(storedFavorites) ? storedFavorites : []).flatMap(entry => {
    if (typeof entry === 'string') return C.person(entry) ? [entry] : [];
    if (!entry || !/^\d+$/.test(entry.senatorId) || !/^\d{4}$/.test(entry.year) || typeof entry.name !== 'string') return [];
    const id = `senador-${entry.senatorId}`;
    savedSenators.set(id, entry);
    return [id];
  });
  const followedPerson = id => savedSenators.get(id) ?? C.person(id);
  const state = {
    highlightCategory: null, othersOpen: false, catsOpen: false, mapLimit: MAP_STEP, rosterLimit: ROSTER_STEP, supplierLimit: 8, supplierQuery: '', month: COVER, mapUF: null, mapOpen: false, mapMetric: 'total', from: 1, to: COVERAGE.length, a: C.byTotal()[0].id, b: C.byTotal()[1].id, topic: 'Todos', stage: 'Todos', projectQuery: '', voter: C.byTotal()[0].id, timeline: C.byTotal()[0].id, timelineTypes: new Set(['gastos','votos','projetos','presenca']), timelineLimit: TIMELINE_STEP, rosterQuery: '', rosterUF:'Todos', rosterParty:'Todos',
    favorites: new Set(favoriteIds),
    motion: !reduced.matches,
    compareMode: 'percent'
  };
  const { UF } = C;
  const color = ['var(--accent)','#c2731a','var(--chart3)'];
  const lab = C.label;
  // catText and scopeText return HTML-safe text: every use is inside innerHTML.
  const catText = category => category === 'Todas' ? 'todas as categorias' : esc(lab(category));
  const scopePeople = () => C.all().filter(p => !p.noExercise&&(C.state.uf === 'Brasil' || p.uf === C.state.uf));
  const scopeRecords = () => scopePeople().flatMap(p => C.cells(p).filter(r => r.month < state.month).map(r => ({...r,person:p.name,idPerson:p.id})));
  const badge = text => `<span class="p-badge">${text}</span>`;
  const editorial = C.model === 'editorial';
  // Every one of these opens a panel on this page, so the editorial uses a plain arrow, not the external-link mark.
  const ext = () => icon(editorial ? 'arrow' : 'external');
  const label = (n, text) => editorial ? `<p class="p-kicker">${text}</p>` : `<p class="p-kicker"><span>${n}</span> ${text}</p>`;
  const directTitle = {'Um total. Muitas histórias.':'Gastos por categoria','O Brasil, mais perto.':'Representantes por estado','Lado a lado. Sem atalhos.':'Comparar dois representantes','Ideias em movimento.':'Projetos de lei','Como decidiram?':'Votações','Um mandato tem muitas dimensões.':'O que ainda não cobrimos','Acompanhe o que muda.':'Acompanhar'};
  const intro = (n, eyebrow, title, description, extra = '', tag = 'h2') => `<div class="p-section-intro"><div>${label(n,eyebrow)}<${tag}>${editorial&&directTitle[title]||title}</${tag}><p class="p-description">${description}</p></div>${extra}</div>`;
  const byName=(a,b)=>a.name.localeCompare(b.name,'pt-BR');
  // A search box beside each list of deputies; the list itself stays a native select.
  const personFilter=selectId=>`<div class="person-combo"><label class="sr-only" for="${selectId}-filter">Buscar deputado</label><input id="${selectId}-filter" class="person-filter" data-filter="${selectId}" type="search" autocomplete="off" placeholder="Buscar deputado" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${selectId}-options"><ul id="${selectId}-options" class="person-options" role="listbox" aria-label="Deputados encontrados" hidden></ul></div>`;
  const personOptionLabel = (p, mode) => mode === 'name' ? p.name
    : `${p.name} · ${[p.uf,p.ufNote].filter(Boolean).join(' · ')}${mode === 'compare' && !C.comparable(p) ? ' (fora da comparação)' : ''}`;
  const personOption = (p, mode) => `<option value="${esc(p.id)}">${esc(personOptionLabel(p, mode))}</option>`;
  const personSelect = (id, selected, mode = 'name') =>
    `<select id="${id}" data-person-options="${mode}">${personOption(C.person(selected), mode)}</select>`;
  let peopleByName;
  const sortedPeople = () => peopleByName ??= [...C.all()].sort(byName);
  function loadPersonOptions(event) {
    const select = event.target.closest('select[data-person-options]');
    if (!select || select.dataset.optionsLoaded) return;
    const selected = select.value;
    select.innerHTML = sortedPeople().map(p => personOption(p, select.dataset.personOptions)).join('');
    select.value = selected;
    select.dataset.optionsLoaded = 'true';
  }
  // Pointerdown precedes the native picker. Focus also covers keyboard and assistive technology.
  document.addEventListener('pointerdown', loadPersonOptions, true);
  document.addEventListener('focusin', loadPersonOptions);
  function setPersonSelection(select, id) {
    if (!select.dataset.optionsLoaded) select.innerHTML = personOption(C.person(id), select.dataset.personOptions);
    select.value = id;
  }
  function followButton(id, full = false) { const on=state.favorites.has(id); return `<button type="button" class="follow-button ${on?'is-following':''}" data-p-follow="${esc(id)}" aria-pressed="${on}" aria-label="${on?'Deixar de acompanhar':'Acompanhar'} ${esc(followedPerson(id).name)}"><svg class="heart" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 6.9 4.5c2.1 0 3.6 1.2 5.1 3 1.5-1.8 3-3 5.1-3 3.5 0 5.5 3.5 4.2 6.8-1.8 4.6-9.3 9.2-9.3 9.2Z"/></svg>${full ? on?'Acompanhando':'Acompanhar':''}</button>`; }
  C.profileFollowButton = (profile) => {
    const id = profile.senatorId ? `senador-${profile.senatorId}` : profile.id;
    if (profile.senatorId) savedSenators.set(id, profile);
    return `${followButton(id, true)}<p class="profile-follow-notice" role="status"></p>`;
  };
  function scopeText(period = C.span()) { const n=scopePeople().length; return `${n} ${n===1?'deputado':'deputados'}${C.state.uf==='Brasil'?'':' · '+UF[C.state.uf][0]} · ${period} · ${catText(C.state.category)}`; }
  // The spending panel follows its month slider; everywhere else the period is the published coverage.
  // The slider moves over calendar months starting at the first covered month (the published coverage is contiguous).
  const rangeText = () => `${months[COVERAGE[0]]} → ${months[state.month-1]}`;
  const rangeValueText = () => `${FULL_MONTHS[COVERAGE[0]]} a ${FULL_MONTHS[state.month-1]} de ${C.state.year}`;
  const periodText = () => {
    const first = window.ClareiaData.coverage[0];
    if (state.month >= COVER) return C.span();
    return state.month - 1 === first ? `${months[first]} ${C.state.year}` : `${months[first]}–${months[state.month-1]} ${C.state.year}`;
  };
  function overview() {
    const people = scopePeople();
    const total = C.sum(people.flatMap(C.cells));
    if (editorial) {
      const n=people.filter(p=>!p.noExercise).length, recs=C.count(people.flatMap(C.cells));
      const stat=(key,value,text,format='number')=>{const final=format==='money'?compact(value):number(value);return `<button class="p-stat" data-p-summary="${key}" aria-label="${final} ${text}"><strong data-counter="${value}" data-format="${format}" aria-hidden="true">${final}</strong> <span aria-hidden="true">${text}</span></button>`;};
      return `<div class="p-overview-head"><h2 class="p-overview-title">Panorama de ${C.state.year}</h2><span>${scopeText()}</span>${C.yearSelector()}${C.yearCollectingNote()}</div><p class="p-overview-sentence">Neste recorte, ${stat('people',n,n===1?'deputado':'deputados')} ${n===1?'soma':'somam'} <span class="p-keep">${stat('expenses',total,'em despesas','money')},</span> distribuídos em <span class="p-keep">${stat('records',recs,'registros')},</span> e ${n===1?'teve':'tiveram'} ${stat('coverage',window.ClareiaData.coverage.length,'meses publicados')} (${C.span()}).${window.ClareiaData.billsApproved?'':' Projetos de lei ainda não foram coletados.'}</p>`;
    }
    return `<div class="p-overview-head">${editorial?`<h2 class="p-overview-title">Panorama de ${C.state.year}</h2>`:label('01',`Panorama de ${C.state.year}`)}<span>${scopeText()}</span>${C.yearSelector()}${C.yearCollectingNote()}</div><div class="p-stats">${[
      ['Pessoas no recorte',people.length,'perfis para conhecer','people'],
      ['Despesas da cota',total,'registros que você pode conferir','expenses'],
      
      ['Registros de despesa',C.count(people.flatMap(C.cells)),'registros oficiais nesta versão','records']
    ].map(([title,value,detail,key])=>`<button class="p-stat" data-p-summary="${key}"><span class="p-stat-label">${title} ${ext()}</span><strong>${key==='expenses'?compact(value):number(value)}</strong><span class="p-stat-detail">${detail}</span></button>`).join('')}</div>`;
  }
  const DONUT_SLICES = 6, OTHERS = '__others', CATEGORY_ROWS = 10, TAIL_SHARE = 0.005;
  const donutRest = groups => groups.filter(g => g.value > 0).sort((a, b) => b.value - a.value).slice(DONUT_SLICES);
  function donutChart(groups, total, highlighted, othersOpen) {
    const positiveTotal = C.shareBase(groups);
    const negativeTotal = groups.reduce((sum,g) => sum + Math.min(0,g.value), 0);
    const valid = positiveTotal > 0;
    const shareLabel = 'das despesas positivas';
    const positive = groups.filter(g => g.value > 0).sort((a, b) => b.value - a.value);
    const rest = donutRest(groups);
    const others = rest.length ? {name: OTHERS, label: `Outras categorias (${rest.length})`, color: '#aab0b9', value: rest.reduce((sum, g) => sum + g.value, 0), members: rest.map(g => g.name)} : null;
    const parts = others ? [...positive.slice(0, DONUT_SLICES), others] : positive;
    const nameOf = g => g.label || lab(g.name);
    const isOn = g => g === others ? othersOpen || others.members.includes(highlighted) : highlighted === g.name;
    let angle = -Math.PI / 2;
    const point = (r, a) => `${100 + r * Math.cos(a)} ${100 + r * Math.sin(a)}`;
    const slices = valid ? parts.map(g => {
      const sweep = g.value / positiveTotal * Math.PI * 2, end = angle + sweep;
      const attrs = `class="donut-segment ${(highlighted || othersOpen) && !isOn(g) ? 'is-dimmed' : ''}" data-donut-slice data-p-highlight="${esc(g.name)}" data-label="${esc(nameOf(g))}" data-detail="${esc(money(g.value))} · ${C.share(g.value, positiveTotal)} ${shareLabel}" tabindex="-1" role="button" aria-pressed="${g === others ? othersOpen : highlighted === g.name}" aria-label="${esc(nameOf(g))}: ${esc(money(g.value))}, ${C.share(g.value, positiveTotal)} ${shareLabel}. ${g === others ? 'Mostrar as demais categorias na lista.' : 'Selecionar categoria.'}"`;
      const shape = sweep >= Math.PI * 2 - 1e-9
        ? `<circle ${attrs} cx="100" cy="100" r="90" fill="none" stroke="${g.color}" stroke-width="16"/>`
        : `<path ${attrs} fill="${g.color}" d="M ${point(98,angle)} A 98 98 0 ${sweep > Math.PI ? 1 : 0} 1 ${point(98,end)} L ${point(82,end)} A 82 82 0 ${sweep > Math.PI ? 1 : 0} 0 ${point(82,angle)} Z"/>`;
      angle = end;
      return shape;
    }).join('') : '';
    const selected = highlighted ? groups.find(g => g.name === highlighted) : othersOpen ? others : null;
    return `<div class="donut-shell"><div class="spend-donut interactive-donut"><svg class="donut-svg" viewBox="0 0 200 200" role="group" aria-label="Composição das despesas. Selecione uma fatia ou use a legenda."><circle cx="100" cy="100" r="90" fill="none" stroke="var(--line)" stroke-width="16"/>${slices}</svg><div class="donut-hole">${selected && selected.value > 0 ? `<span>${esc(nameOf(selected))}</span><strong class="is-exact">${money(selected.value)}</strong><small>${C.share(selected.value, positiveTotal)} ${shareLabel}</small>` : `<span>${periodText()}</span><strong>${compact(total)}</strong><small>valor líquido</small>`}</div></div></div>${negativeTotal < 0 ? `<p class="donut-adjustment">Ajustes negativos de ${money(negativeTotal)} não entram nas fatias. As fatias somam ${money(positiveTotal)} em categorias positivas; o total líquido ao centro já desconta os ajustes.</p>` : ''}<div class="donut-readout" aria-live="polite" data-rest-label="${valid ? 'Explore as categorias' : 'Composição indisponível'}" data-rest-detail="${valid ? 'Selecione uma fatia ou uma linha da legenda.' : 'Consulte a legenda: o recorte está vazio ou contém ajustes negativos.'}"><strong>${selected ? esc(nameOf(selected)) : valid ? 'Explore as categorias' : 'Composição indisponível'}</strong><span>${selected ? `${money(selected.value)} · ${selected.value < 0 ? 'ajuste negativo' : `${C.share(selected.value, positiveTotal)} ${shareLabel}`}` : valid ? 'Selecione uma fatia ou uma linha da legenda.' : 'Consulte a legenda: o recorte está vazio ou contém ajustes negativos.'}</span></div>`;
  }
  function previewDonut(category) {
    const panel = $('.donut-panel');
    if (!panel) return;
    const slices = [...panel.querySelectorAll('[data-donut-slice]')];
    const legend = [...panel.querySelectorAll('.donut-legend [data-p-highlight]')];
    const selected = legend.find(s => s.getAttribute('aria-pressed') === 'true');
    const name = category || selected?.dataset.pHighlight;
    const active = slices.find(s => s.dataset.pHighlight === name) || legend.find(s => s.dataset.pHighlight === name);
    slices.forEach(s => {
      s.classList.toggle('is-preview', s.dataset.pHighlight === active?.dataset.pHighlight);
      s.classList.toggle('is-dimmed', Boolean(active && s.dataset.pHighlight !== active.dataset.pHighlight));
    });
    panel.querySelectorAll('.donut-legend [data-p-highlight]').forEach(b => b.classList.toggle('is-preview', b.dataset.pHighlight === active?.dataset.pHighlight));
    const readout = panel.querySelector('.donut-readout');
    readout.querySelector('strong').textContent = active ? active.dataset.label : readout.dataset.restLabel;
    readout.querySelector('span').textContent = active ? active.dataset.detail : readout.dataset.restDetail;
  }
  // With many months each bar is too narrow for a full value; the exact one stays in the aria-label and the click.
  const barLabel=cents=>{const sign=cents<0?'−':'',abs=Math.abs(cents),br=(v,d)=>v.toLocaleString('pt-BR',{maximumFractionDigits:d});if(abs>=99950000)return `${sign}${br(Math.round(abs/10000000)/10,1)}<br>mi`;if(abs>=9995000)return `${sign}${br(Math.round(abs/100000),0)}<br>mil`;if(abs>=99950)return `${sign}${br(Math.round(abs/10000)/10,1)}<br>mil`;return `${sign}${br(Math.round(abs/100),0)}<br>R$`;};
  const SUPPLIER_STEP=10;
  function spending() {
    const monthTotals = months.map(() => 0), categoryTotals = new Map(), supplierTotals = new Map();
    const highlightedMonths = months.map(() => 0);
    let total = 0;
    for (const p of scopePeople()) for (const row of C.cells(p)) {
      const { month, category, supplier, amount } = row;
      monthTotals[month] += amount;
      if (category === state.highlightCategory) highlightedMonths[month] += amount;
      if (month >= state.month) continue;
      total += amount;
      categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
      let bySupplier = supplierTotals.get(category);
      if (!bySupplier) supplierTotals.set(category, bySupplier = new Map());
      bySupplier.set(supplier, (bySupplier.get(supplier) || 0) + amount);
    }
    const groups=window.ClareiaData.categories.map((name,i)=>({name,color:PALETTE[i%PALETTE.length],value:categoryTotals.get(name) ?? 0}));
    if(editorial)groups.sort((a,b)=>b.value-a.value);
    const positiveTotal = C.shareBase(groups);
    const shareLabel = 'das despesas positivas';
    const restNames = new Set(donutRest(groups).map(g => g.name));
    // A category excluded by the filter is not zero; say so instead of printing R$ 0.
    const out=g=>editorial&&C.state.category!=='Todas'&&g.name!==C.state.category;
    const highlighted = editorial && groups.some(g=>g.name===state.highlightCategory && !out(g)) ? state.highlightCategory : null;
    const filtered = C.state.category !== 'Todas';
    const mainNames = new Set(filtered ? groups.map(g=>g.name) : groups.filter(g=>g.value>0&&g.value/positiveTotal>=TAIL_SHARE).sort((a,b)=>b.value-a.value).slice(0,CATEGORY_ROWS).map(g=>g.name));
    const tailGroups = groups.filter(g=>!mainNames.has(g.name)), tailAdjustments = tailGroups.filter(g=>g.value<0);
    const catsExpanded = state.catsOpen || state.othersOpen || (highlighted && !mainNames.has(highlighted));
    const shownGroups = catsExpanded ? groups : groups.filter(g=>mainNames.has(g.name));
    const rovingName = (shownGroups.find(g=>g.name===state.highlightCategory&&!out(g))||shownGroups.find(g=>!out(g)))?.name;
    const maxMonth=Math.max(1,...monthTotals);
    const monthPart=i=>highlightedMonths[i];
    // One row per supplier inside each category: a category total is never shown next to a single supplier's name.
    const suppliers=groups.filter(g=>!out(g)).flatMap(g=>[...(supplierTotals.get(g.name) ?? [])]
      .map(([name,value])=>({name,category:g.name,value})).sort((a,b)=>b.value-a.value));
    // Long lists grow ten at a time and can be searched; nothing beyond the visible rows is rendered.
    const supplierQuery=folded(state.supplierQuery).trim(),found=supplierQuery?suppliers.filter(s=>folded(s.name).includes(supplierQuery)):suppliers,shownSuppliers=found.slice(0,state.supplierLimit);
    return `${intro('02','Siga o dinheiro','Um total. Muitas histórias.','Arraste o período e veja de que é feita a conta. Cada categoria leva aos registros que a compõem.',badge('Cota parlamentar'))}
      <div class="spending-grid"><div class="p-panel donut-panel"><div class="donut-caption"><span>Composição das despesas</span><button data-p="spend-evidence" aria-label="Como calculamos as despesas">${editorial?'Como chegamos nisso? →':icon('info')}</button></div>${donutChart(groups,total,highlighted,state.othersOpen)}<div class="donut-legend">${shownGroups.map(g=>`<button ${editorial ? `data-p-highlight="${esc(g.name)}" data-label="${esc(lab(g.name))}" data-detail="${esc(money(g.value))} · ${g.value < 0 ? 'ajuste negativo' : `${C.share(g.value, positiveTotal)} ${shareLabel}`}" aria-pressed="${highlighted===g.name}" tabindex="${g.name===rovingName?0:-1}" ${out(g)?'disabled':''}` : `data-p-category="${esc(g.name)}"`} style="--cat:${g.color}" class="${highlighted && highlighted!==g.name || state.othersOpen && !restNames.has(g.name)?'category-muted':''}"><span><i></i><span class="legend-name">${esc(lab(g.name))}${g.value<0?`<em>ajuste de ${money(g.value)}, fora das fatias</em>`:''}</span></span>${out(g)?'<strong class="is-out">fora do filtro</strong><small></small>':`<strong>${compact(g.value)}</strong><small>${g.value < 0 ? 'ajuste' : C.share(g.value, positiveTotal)}</small>`}</button>`).join('')}</div>${tailGroups.length?`<div class="donut-tail">${!catsExpanded&&tailAdjustments.length?`<p class="p-small">${tailAdjustments.length===1?'Ajuste negativo fora das fatias':'Ajustes negativos fora das fatias'}: ${tailAdjustments.map(g=>`${esc(lab(g.name))} (${money(g.value)})`).join('; ')}.</p>`:''}${catsExpanded?'<button class="p-link" data-p="fewer-cats">Mostrar menos</button>':`<button class="p-link" data-p="more-cats">Mostrar mais ${tailGroups.length} ${tailGroups.length===1?'categoria':'categorias'} →</button><p class="p-small">Abaixo de 0,5% das despesas positivas, ajustes e valores negativos.</p>`}</div>`:''}</div>
      <div class="spend-details">${COVERAGE.length<3?`<div class="range-heading"><h3>Por mês · ${periodText()}</h3></div>`:`<div class="range-heading"><h3>Explore o ano</h3><output for="spend-range">${rangeText()}</output></div><label class="sr-only" for="spend-range">Último mês incluído nas despesas</label><input id="spend-range" class="month-range" type="range" min="${COVERAGE[0]+1}" max="${COVER}" value="${state.month}" aria-valuetext="${rangeValueText()}"><div class="month-markers">${COVERAGE.map(i=>`<span>${months[i]}</span>`).join('')}</div>`}
      <div class="${COVERAGE.length>6?'many ':''}${PROVISIONAL.size?'has-provisional ':''}p-mini-bars" style="--cols:${COVERAGE.length}">${COVERAGE.map(i=>{const m=months[i],value=monthTotals[i],prov=PROVISIONAL.has(i);return `<button data-p-month="${i+1}" class="${i<state.month?'included':''}"${prov?` title="${esc(PROVISIONAL_NOTE)}"`:''} aria-label="Incluir até ${m}: ${money(value)} no mês${prov?', provisório':''}${highlighted?', sendo '+money(monthPart(i))+' em '+esc(highlighted):''}"><strong class="bar-value" aria-hidden="true" style="--height:${Math.max(2,value/maxMonth*100)}%">${COVERAGE.length>6?barLabel(value):compact(value)}</strong><span style="--height:${Math.max(2,value/maxMonth*100)}%;${highlighted?'background:var(--line)':''}">${highlighted?`<i class="category-bar-part" style="height:${value?monthPart(i)/value*100:0}%;background:${groups.find(g=>g.name===highlighted).color}"></i>`:''}</span><small aria-hidden="true">${m}</small>${prov?'<em class="bar-provisional" aria-hidden="true">provisório</em>':''}</button>`;}).join('')}</div>
      ${editorial?`<div class="category-focus" aria-live="polite">${highlighted?`<p><strong>${esc(lab(highlighted))}</strong>: ${compact(groups.find(g=>g.name===highlighted).value)} · ${groups.find(g=>g.name===highlighted).value<0?'ajuste negativo, fora das fatias.':`${C.share(groups.find(g=>g.name===highlighted).value, positiveTotal)} das despesas positivas (${periodText()}).`}</p><p class="p-small">A cor destaca a parcela da categoria. O total e a escala permanecem iguais.</p><button class="p-link" data-p-drill="${esc(highlighted)}">Ver fornecedores de ${esc(lab(highlighted))} →</button><button class="category-clear" data-p="clear-highlight">Limpar destaque</button>`:''}</div>`:''}<h3 class="supplier-heading">Fornecedores das despesas</h3><p class="p-small">Fornecedores nos registros oficiais selecionados. Fornecedores com CNPJ aparecem pela razão social, que pode ser o nome de um empresário individual. Pessoa física sem CNPJ aparece como 'Fornecedor pessoa física'. Nomes de fornecedores sem CNPJ válido que não parecem de empresa não são exibidos, para proteger possíveis pessoas físicas.</p><label class="activity-search supplier-search"><span class="sr-only">Buscar fornecedor</span><input id="supplier-search" type="search" autocomplete="off" placeholder="Buscar fornecedor" value="${esc(state.supplierQuery)}"></label><div class="supplier-list">${shownSuppliers.map((s,i)=>`<button data-p-supplier="${esc(s.name)}" data-category="${esc(s.category)}" class="${highlighted && highlighted!==s.category?'category-muted':''}" ${highlighted===s.category?'data-highlighted="true"':''}><span class="supplier-index">${String(i+1).padStart(2,'0')}</span><span>${esc(s.name)}<small>${esc(lab(s.category))}</small></span><b>${compact(s.value)}</b>${ext()}</button>`).join('')||`<p class="p-small">${supplierQuery?'Nenhum fornecedor encontrado para essa busca.':'Sem registros neste recorte.'}</p>`}</div><div class="supplier-more">${found.length>shownSuppliers.length?`<button class="p-link" data-p="more-suppliers">Mostrar mais ${Math.min(SUPPLIER_STEP,found.length-shownSuppliers.length)} de ${number(found.length)} fornecedores →</button>`:''}${state.supplierLimit>8&&shownSuppliers.length>8?'<button class="p-link" data-p="fewer-suppliers">Mostrar menos</button>':''}</div><button class="p-link" data-p="spend-evidence">Como chegamos nisso? ${ext()}</button><p class="p-small spend-scope">${scopeText(periodText())} · não inclui salários, gabinete ou emendas.</p></div></div>`;
  }
  // Packed hex grid: c counts half-tile steps so rows interlock; neighbours sit roughly where they are on the map.
  function tileMap(values) {
    // Intensity means "larger value", so only positive values are scaled, against the largest positive one.
    const max=Math.max(1,...[...values.values()].filter(v=>v!==null&&v>0));
    // Same packed layout as before; slightly longer steps leave an even gap between tiles.
    return `<svg class="uf-map" viewBox="0 0 410 384" role="group" aria-label="Mapa esquemático das 27 unidades federativas, não geográfico">${Object.entries(UF).map(([uf,[name,c,r]])=>{
      const x=10+c*28.5,y=10+r*44, available=C.all().some(p=>!p.noExercise&&p.uf===uf), value=values.get(uf);
      return `<g role="button" tabindex="0" data-p-uf="${uf}" aria-label="${name}${available?' — '+mapFormat(value):' — sem dados neste recorte'}" aria-pressed="${state.mapUF===uf}" class="uf-tile ${available?'has-data':''} ${available&&value<0?'negative':''} ${available&&value>0&&value/max>.55?'strong':''} ${state.mapUF===uf?'selected':''}" transform="translate(${x} ${y})"><path class="tile-hit" aria-hidden="true" d="M0 12 25 0 50 12 50 40 25 52 0 40Z"/><path style="${available&&value>=0?'fill:var(--accent);fill-opacity:'+(.2+.8*value/max):''}" d="M0 12 25 0 50 12 50 40 25 52 0 40Z"/><text x="25" y="${available?25:31}" text-anchor="middle">${uf}</text>${available?`<text class="tile-value" x="25" y="38" text-anchor="middle">${esc(tileValue(value))}</text>`:''}<title>${name}${available?' · '+mapFormat(value):' · sem dados'}</title></g>`;
    }).join('')}</svg>`;
  }
  const tileValue=v=>compact(v).replace(/R\$\s/,'').replace(/\smilh(?:ão|ões)$/,' mi');
  const UF_OF={AC:'do',AM:'do',AP:'do',CE:'do',DF:'do',ES:'do',MA:'do',PA:'do',PI:'do',PR:'do',RJ:'do',RN:'do',RS:'do',TO:'do',BA:'da',PB:'da'};
  const narrow=matchMedia('(max-width:800px)');
  // Only a direct visit to a state address makes the state name the page title.
  let stateTitle='h3', selectKeys=false;
  function miniMap() {
    return `<svg class="mini-map" viewBox="0 0 410 384" aria-hidden="true" focusable="false">${Object.entries(UF).map(([uf,[,c,r]])=>`<path ${state.mapUF===uf?'class="selected" ':''}transform="translate(${10+c*28.5} ${10+r*44})" d="M0 12 25 0 50 12 50 40 25 52 0 40Z"/>`).join('')}</svg>`;
  }
  const ufNoteLine=list=>{const n=list.filter(p=>p.ufNote).length;return n?`<p class="p-small">Inclui ${n} ${n===1?'deputado':'deputados'} com UF não confirmada mês a mês.</p>`:'';};
  function mapValue(uf) {
    const people=C.all().filter(p=>!p.noExercise&&p.uf===uf);
    if(!people.length)return null;
    // A partial total is missing months, not a smaller cost: it never enters the average per representative.
    if(state.mapMetric==='average'){const comparable=people.filter(C.comparable);return comparable.length?C.sum(comparable.flatMap(C.cells))/comparable.length:null;}
    return C.sum(people.flatMap(C.cells));
  }
  function mapFormat(value) {return money(value);}
  function mapControls() {
    return `<div class="map-metrics"><div class="map-metric-row"><span id="map-metric-label">Colorir por</span><div class="map-segment" role="group" aria-labelledby="map-metric-label">${[['total','Total de despesas'],['average','Por representante']].map(([value,label])=>`<button type="button" data-p="map-metric" data-value="${value}" aria-pressed="${state.mapMetric===value}">${label}</button>`).join('')}</div></div><p class="p-small">Mais intenso = maior valor neste recorte. Ausência de dados tem preenchimento distinto. ${C.state.category==='Todas'?'Todas as categorias':catText(C.state.category)}. ${C.span()}.</p><button class="p-link" data-p="map-evidence">Como chegamos nisso? →</button></div>`;
  }
  // Hit areas for every person go first, under all visible points: a large target must never cover another person's point.
  function linkedChart() {
    const cov=window.ClareiaData.coverage, people=[...new Set([state.a,state.b])].map(C.person), start=cov[state.from-1],end=cov[state.to-1];
    const value=(p,i)=>cov.includes(i)?C.sum(C.cells(p).filter(r=>r.month===i)):null;
    const seen=people.flatMap(p=>cov.map(i=>value(p,i))).filter(v=>v!==null),hi=Math.max(0,...seen),lo=Math.min(0,...seen),range=hi-lo;
    const ticks=range===0?[0]:lo<0&&hi>0?[lo,0,hi]:hi>0?[0,hi/2,hi]:[lo,lo/2,0];
    // The x domain is the published coverage; value labels sit in a left gutter and series names at the right end, outside the plot.
    const X0=124,X1=570,PAD=36,y=v=>range?215-(v-lo)/range*175:127.5;
    const x=i=>cov.length<2?(X0+X1)/2:X0+PAD+cov.indexOf(i)*((X1-X0-2*PAD)/(cov.length-1));
    const ends=people.map(p=>{const vals=cov.map(i=>value(p,i)),last=vals.findLastIndex(v=>v!==null);return last<0?null:y(vals[last]);});
    if(ends.length===2&&ends[0]!==null&&ends[1]!==null&&Math.abs(ends[0]-ends[1])<22){const mid=(ends[0]+ends[1])/2,upper=ends[0]<=ends[1];ends[0]=mid+(upper?-12:12);ends[1]=mid+(upper?12:-12);}
    const band=cov.length>=3?`<rect x="${x(start)-18}" y="22" width="${x(end)-x(start)+36}" height="196" fill="var(--accent)" opacity=".08"/>`:'';
    return `<div class="linked-chart-body${cov.length>4?' is-year':''}"><p class="records-note">${months[start]}–${months[end]} ${C.state.year} · ${catText(C.state.category)} · valores mensais absolutos. O recorte abaixo não altera os totais do período acima.</p><svg class="linked-lines" viewBox="0 -14 760 269" role="group" aria-label="Comparação mensal; pontos abrem os registros">${band}${ticks.map(v=>`<line x1="${X0}" x2="${X1}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text class="y-tick" x="${X0-10}" y="${y(v)+5}" text-anchor="end">${compact(v)}</text>`).join('')}${people.map((p,j)=>{const vals=cov.map(i=>value(p,i));return `<path fill="none" pointer-events="none" stroke="${color[j]}" stroke-width="3" d="${vals.map((v,k)=>v===null?'':`${k?'L':'M'}${x(cov[k])} ${y(v)}`).join(' ')}"/>${ends[j]===null?'':`<text class="line-label" pointer-events="none" x="${X1+14}" y="${ends[j]+5}" text-anchor="start" style="fill:${color[j]}">${esc(p.name.split(' ')[0])}</text>`}${vals.map((v,k)=>v===null?'':`<g class="chart-point" role="button" tabindex="0" data-action="month" data-id="${p.id}" data-month="${cov[k]}" data-cx="${x(cov[k])}" data-cy="${y(v)}" opacity="${cov[k]>=start&&cov[k]<=end?1:.25}" aria-label="${esc(p.name)}, ${months[cov[k]]}: ${money(v)}. Abrir registros"><title>${esc(p.name)} · ${months[cov[k]]} · ${money(v)}</title><rect class="chart-hit" x="${x(cov[k])-22}" y="${y(v)-22}" width="44" height="44" fill="transparent"/><circle class="chart-dot" cx="${x(cov[k])}" cy="${y(v)}" r="5" fill="${color[j]}"/></g>`).join('')}`;}).join('')}${cov.map(i=>`<text class="x-label" x="${x(i)}" y="242" text-anchor="middle">${months[i]}</text>`).join('')}</svg><div class="linked-totals">${people.map((p,j)=>{const rows=C.cells(p).filter(r=>r.month>=start&&r.month<=end);return `<div style="border-color:${color[j]}"><b>${esc(p.name)}</b><strong>${money(C.sum(rows))}</strong><small>${C.count(rows)} registros no período selecionado · ${p.months} meses no recorte</small></div>`;}).join('')}</div><details><summary>Ver dados em tabela</summary><div class="table-scroll"><table class="data-table"><thead><tr><th>Mês</th>${people.map(p=>`<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${cov.filter(i=>i>=start&&i<=end).map(i=>`<tr><th>${months[i]}</th>${people.map(p=>`<td>${value(p,i)===null?'Fora do recorte':money(value(p,i))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details><p class="p-small">Clique em um ponto para conferir os registros. Uma variação não prova irregularidade. Fora do recorte é diferente de gasto zero.</p></div>`;
  }
  function linkedExplorer() {
    const ranges=COVERAGE.length<3?'':`<div class="linked-ranges"><label>De <output id="linked-from-label">${months[COVERAGE[state.from-1]]}</output><input id="linked-from" type="range" min="1" max="${COVERAGE.length}" value="${state.from}" aria-label="Mês inicial da comparação"></label><label>Até <output id="linked-to-label">${months[COVERAGE[state.to-1]]}</output><input id="linked-to" type="range" min="1" max="${COVERAGE.length}" value="${state.to}" aria-label="Mês final da comparação"></label></div>`;
    return `<div class="linked-explorer"><h3>O que mudou mês a mês?</h3><p class="p-small">As duas pessoas escolhidas acima alimentam este gráfico.</p>${ranges}<div id="linked-result">${linkedChart()}</div></div>`;
  }
  function atlasDetail(map) {
    if(!state.mapUF)return `<p class="p-kicker">Brasil</p><h3>Escolha um estado.</h3><p class="p-small">Toque num estado do mapa, ou use a lista, para conhecer os deputados dele neste recorte. A UF indica o estado de representação, não o local onde a despesa ocorreu.</p>`;
    const ppl=C.all().filter(p=>!p.noExercise&&p.uf===state.mapUF);
    const title=`<${stateTitle} class="atlas-title" tabindex="-1">Deputados federais ${UF_OF[state.mapUF]??'de'} ${UF[state.mapUF][0]}</${stateTitle}>`;
    const note='<p class="p-small">A UF indica o estado de representação. Não é o local onde a despesa ocorreu.</p>';
    const numbers=ppl.length?`<div class="atlas-numbers"><div><strong>${ppl.length}</strong><span>${ppl.length===1?'deputado neste recorte':'deputados neste recorte'}</span></div><div><strong>${mapFormat(mapValue(state.mapUF))}</strong><span>${state.mapMetric==='average'?'cota por representante':'cota total'} · ${C.span()}${editorial?' · valor exato':''}</span></div></div>`:'';
    const head=map===undefined?`${title}${note}${numbers}`:`<div class="atlas-row" id="atlas-state"><div>${title}${numbers}</div><button type="button" class="atlas-mini" data-p="map-toggle" aria-expanded="${state.mapOpen}" aria-controls="atlas-map">${miniMap()}<span>${state.mapOpen?'Fechar mapa':'Abrir mapa'}</span></button></div>${map}${note}`;
    return `${head}
      ${ppl.length?`${ufNoteLine(ppl)}<div class="atlas-people">${[...ppl].sort(byName).slice(0,state.mapLimit).map(p=>`<div>${C.avatar(p)}<button data-action="profile" data-id="${p.id}"><b>${esc(p.name)}</b><small>Deputado(a) federal · ${esc([p.uf,p.ufNote].filter(Boolean).join(" · "))}</small></button>${followButton(p.id)}</div>`).join('')}</div>${C.listMore(ppl.length,state.mapLimit,MAP_STEP,'map','deputados')}<button type="button" class="outline-button" data-action="csv-state" data-uf="${state.mapUF}">Baixar CSV</button><button class="p-primary" data-p="apply-state">Explorar ${UF[state.mapUF][0]} ${icon('arrow')}</button>`:`<div class="map-empty">${icon('database')}<p>Indisponível não significa zero.</p><span>Nenhum deputado desta amostra representa este estado.</span></div>`}`;
  }
  function atlas() {
    const values = new Map(Object.keys(UF).map(uf => [uf, mapValue(uf)]));
    const select=`<label class="map-select">Escolher estado<select id="map-select"><option value="" ${state.mapUF?'':'selected'}>Escolha um estado</option>${Object.entries(UF).sort((a,b)=>a[1][0].localeCompare(b[1][0],'pt-BR')).map(([uf,[name]])=>`<option value="${uf}" ${state.mapUF===uf?'selected':''}>${name}</option>`).join('')}</select></label>`;
    const canvas=`<div class="map-topline"><span>BRASIL / UNIDADES FEDERATIVAS</span><button data-p="map-reset">Visão inicial ↺</button></div>${mapControls()}${tileMap(values)}<div class="map-key"><span><i class="filled"></i>Com dados</span><span><i></i>Sem dados</span>${[...values.values()].some(value=>value<0)?'<span><i class="negative"></i>Valor líquido negativo</span>':''}</div><p class="p-small">Mapa esquemático por UF, não geográfico.</p>${ufNoteLine(C.all().filter(p=>!p.noExercise))}`;
    // On narrow screens the state list comes first, so it is also first in reading order.
    const inner=narrow.matches?select+canvas:canvas+select;
    const compact=narrow.matches&&state.mapUF;
    const body=compact?`<div class="atlas-detail" id="atlas-detail">${atlasDetail(`<div class="map-canvas" id="atlas-map"${state.mapOpen?'':' hidden'}>${inner}</div>`)}</div>`:`<div class="map-canvas">${inner}</div><div class="atlas-detail" id="atlas-detail" aria-live="polite">${atlasDetail()}</div>`;
    return `${intro('03','Atlas de representantes','O Brasil, mais perto.','Escolha um estado. Descubra as pessoas por trás dos números e leve o recorte para o restante da página.',badge(`27 UFs · ${new Set(C.all().map(p=>p.uf).filter(Boolean)).size} com deputados neste recorte`))}<div class="atlas-grid${compact?' has-state':''}">${body}</div>`;
  }
  function pickState(uf, browsing=false) {
    state.mapUF=uf;state.mapLimit=MAP_STEP;state.mapOpen=browsing;syncEstado();renderPart('atlas',atlas);
    if(!uf||!narrow.matches||browsing)return false;
    $('#atlas .atlas-title')?.focus({preventScroll:true});
    $('#atlas .atlas-row')?.scrollIntoView({block:'start',behavior:state.motion&&!reduced.matches?'smooth':'instant'});
    return true;
  }
  const comparisonModes=['percent','ratio','amount'];
  let comparisonHoverTimer;
  function comparisonCenter(a,b,av,bv){
    const cmp=C.compareValues(av,bv),an=esc(a.name.split(' ')[0]),bn=esc(b.name.split(' ')[0]);
    const direction=`a ${cmp.more?'mais':'menos'} para ${an} do que para ${bn}`;
    const percent=cmp.equal
      ? [cmp.percent===null?money(0):'0%','Valores iguais']
      : cmp.percent===null
        ? [compact(cmp.diff),`${direction}. ${bv>0?an:bn} tem valor ${bv===0?'zero':'negativo'} neste recorte, então não há base para uma porcentagem.`]
        : [`${number(cmp.percent)}%`,direction];
    const ratio=av>0&&bv>0?Math.max(av,bv)/Math.min(av,bv):null;
    const times=ratio===null
      ? ['—','A comparação em vezes exige dois valores positivos.']
      : [`${ratio.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}×`,cmp.equal?'Valores iguais':`Valor de ${cmp.more?an:bn} em relação ao de ${cmp.more?bn:an}`];
    const amount=[money(cmp.diff),cmp.equal?'Valores iguais':direction];
    const readings={percent,ratio:times,amount};
    return `<div class="comparison-center"><span class="vs">×</span><div class="compare-summary" aria-live="polite">
      <button type="button" class="compare-reading-toggle" data-p="compare-cycle" aria-label="Alternar formato da comparação. ${readings[state.compareMode][0]}" aria-describedby="compare-reading-note">${comparisonModes.map(mode=>
        `<span data-compare-reading="${mode}" aria-hidden="${mode!==state.compareMode}"><strong>${readings[mode][0]}</strong></span>`).join('')}</button>
      <div id="compare-reading-note">${comparisonModes.map(mode=>
        `<p data-compare-note="${mode}" aria-hidden="${mode!==state.compareMode}">${readings[mode][1]}</p>`).join('')}</div></div>
      ${editorial&&a.months!==b.months&&C.state.metric!=='mensal'?`<p class="tenure-note">Meses no recorte diferentes (${a.months} × ${b.months}). Compare por mês.</p>`:''}<button data-p="compare-evidence">Como chegamos nisso? →</button></div>`;
  }
  function cycleComparisonReading(){
    state.compareMode=comparisonModes[(comparisonModes.indexOf(state.compareMode)+1)%comparisonModes.length];
    for(const reading of document.querySelectorAll('#comparacao :is([data-compare-reading],[data-compare-note])')){
      const mode=reading.dataset.compareReading??reading.dataset.compareNote;
      reading.setAttribute('aria-hidden',String(mode!==state.compareMode));
    }
    const toggle=$('#comparacao .compare-reading-toggle');
    const current=toggle?.querySelector('[aria-hidden="false"]');
    if(current)toggle.setAttribute('aria-label',`Alternar formato da comparação. ${current.textContent}`);
  }
  function stopComparisonHover(){
    clearInterval(comparisonHoverTimer);
    comparisonHoverTimer=undefined;
  }
  function startComparisonHover(toggle){
    stopComparisonHover();
    comparisonHoverTimer=setInterval(()=>{
      if(!toggle.isConnected||!toggle.matches(':hover')||document.hidden){stopComparisonHover();return;}
      cycleComparisonReading();
    },3000);
  }
  function comparison() {
    const a=C.person(state.a),b=C.person(state.b), get=p=>C.sum(C.cells(p))/(C.state.metric==='mensal'?p.months:1), av=get(a),bv=get(b);
    const blocked=[a,b].filter(p=>!C.comparable(p));
    const head=`${intro('04','Comparação com contexto','Lado a lado. Sem atalhos.','Escolha duas pessoas e compare a mesma métrica, no mesmo período. Abra as evidências antes de tirar conclusões.')}
      <div class="compare-controls"><div class="person-pick"><label>Primeiro representante${personSelect('compare-a',state.a,'compare')}</label>${personFilter('compare-a')}</div><button class="swap-button" data-p="swap" aria-label="Inverter representantes">⇄</button><div class="person-pick"><label>Segundo representante${personSelect('compare-b',state.b,'compare')}</label>${personFilter('compare-b')}</div><div class="p-metric" role="group" aria-label="Comparação total ou por mês"><button data-p-metric="total" aria-pressed="${C.state.metric==='total'}">Total</button><button data-p-metric="mensal" aria-pressed="${C.state.metric==='mensal'}">Por mês</button></div></div>`;
    if(blocked.length)return head+`<div class="compare-blocked" role="note">${blocked.map(p=>`<p><strong>${esc(p.name)}</strong>: ${p.noExercise?`não tem exercício de mandato confirmado em ${C.state.year}, então não há gastos para comparar.`:esc(C.exclusionNote(p))}</p>`).join('')}<button class="p-link" data-action="profile" data-id="${blocked[0].id}">Abrir o perfil de ${esc(blocked[0].name.split(' ')[0])} →</button></div>`;
    return `${head}
      <div class="comparison-board"><div class="compare-person">${C.avatar(a)}<div><p>${a.months} meses no recorte</p><h3>${esc(a.name)}</h3>${followButton(a.id,true)}</div><button data-action="evidence" data-id="${a.id}" data-kind="gastos" class="compare-total">${compact(av)} →</button></div>${comparisonCenter(a,b,av,bv)}<div class="compare-person second">${C.avatar(b)}<div><p>${b.months} meses no recorte</p><h3>${esc(b.name)}</h3>${followButton(b.id,true)}</div><button data-action="evidence" data-id="${b.id}" data-kind="gastos" class="compare-total">${compact(bv)} →</button></div></div>
      <div class="compare-breakdown">${(()=>{const cats=window.ClareiaData.categories,val=(p,cat)=>C.sum(C.cells(p).filter(r=>r.category===cat))/(C.state.metric==='mensal'?p.months:1),max=Math.max(1,...cats.flatMap(cat=>[Math.abs(val(a,cat)),Math.abs(val(b,cat))])),has=(p,cat)=>C.cells(p).some(r=>r.category===cat);return cats.filter(cat=>has(a,cat)||has(b,cat)).map(cat=>{const x=val(a,cat),y=val(b,cat);return `<div class="compare-category"><span>${compact(x)}</span><div class="left-bar"><i style="width:${Math.abs(x)/max*100}%"></i></div><b>${esc(lab(cat))}</b><div class="right-bar"><i style="width:${Math.abs(y)/max*100}%"></i></div><span>${compact(y)}</span></div>`;}).join('')})()}</div>${window.ClareiaData.billsApproved?`<div class="compare-projects">${(()=>{const pmax=Math.max(1,a.approved??0,b.approved??0),cell=p=>`<button data-action="evidence" data-id="${p.id}" data-kind="projetos"><b>${p.approved===null?C.pending:C.approvedText(p)}</b></button>`,bar=(p,side)=>`<div class="${side}-bar"><i style="width:${(p.approved??0)/pmax*100}%"></i></div>`;return `<div class="compare-category">${cell(a)}${bar(a,'left')}<b>Projetos aprovados <small>${C.billsPeriod()}</small></b>${bar(b,'right')}${cell(b)}</div>`;})()}<p>PL, PLP e PEC em que o deputado é proponente (autor) e que viraram norma jurídica. Mede produção legislativa e não tem relação com o valor gasto.</p></div>`:''}<div class="compare-foot"><p>${C.span()} · ${catText(C.state.category)} · ${C.state.metric==='mensal'?'média por mês no recorte':'total de despesas'}${a.months!==b.months?' · tempos em exercício diferentes':''}</p><button class="p-link" data-p="ask-comparison">Investigar esta comparação ${icon('arrow')}</button></div>${linkedExplorer()}`;
  }
  function directoryCards() {
    const normalize=s=>s.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const ppl=C.all().filter(p=>(state.rosterUF==='Todos'||p.uf===state.rosterUF)&&(state.rosterParty==='Todos'||p.party===state.rosterParty)&&normalize(p.name).includes(normalize(state.rosterQuery))),shown=ppl.slice(0,state.rosterLimit);
    const head=editorial&&ppl.length?`<div class="directory-head" aria-hidden="true"><span>Representante</span><span>Despesas ${C.state.metric==='mensal'?'por mês':'no recorte'}</span><span>Projetos${C.state.metric==='mensal'&&!window.ClareiaData.billsApproved?' por mês':''}</span><span></span></div>`:'';
    return ppl.length?head+shown.map(p=>`<article class="directory-card"><div class="directory-person">${C.avatar(p)}<div><h3>${esc(p.name)}</h3><p>${esc(C.context(p))} · ID Câmara ${p.officialId}</p></div>${followButton(p.id)}</div><div class="directory-stats"><button data-action="evidence" data-id="${p.id}" data-kind="gastos">${p.noExercise?`<b class="no-exercise">Sem exercício confirmado em ${C.state.year}</b><small class="${p.exerciseReviewMonths?.length?'held-tag':''}">${p.exerciseReviewMonths?.length?'exercício em revisão · fora do ranking':'não entra no ranking de gastos'}</small>`:p.heldMonths?.length&&!p.cells.length?`<b class="no-exercise">Em revisão</b><small class="${p.exerciseReviewMonths?.length?'held-tag':''}">${p.exerciseReviewMonths?.length?'exercício em revisão · fora do ranking':`${p.heldMonths.length===1?'1 mês':p.heldMonths.length+' meses'} aguardando conferência`}</small>`:`<b>${compact(C.sum(C.cells(p))/(C.state.metric==='mensal'?p.months:1))}</b><small class="${p.heldMonths?.length||p.exerciseReviewMonths?.length||C.fewMonths(p)?'held-tag':''}">${p.heldMonths?.length?`parcial · ${p.heldMonths.length===1?'1 mês':p.heldMonths.length+' meses'} em revisão`:p.exerciseReviewMonths?.length?'exercício em revisão · fora do ranking':C.fewMonths(p)?`exerceu ${p.exercisedMonths} de ${window.ClareiaData.coverage.length} meses · fora do ranking`:`despesas ${C.state.metric==='mensal'?'por mês':'no recorte'}`}</small>`}</button><button data-action="evidence" data-id="${p.id}" data-kind="projetos"><b>${p.projects===null?C.pending:number(p.projects)}</b><small>${p.projects===null?`projetos ${C.state.metric==='mensal'?'por mês':'apresentados'}`:'projetos como proponente'}</small></button></div><div class="directory-actions"><button data-action="profile" data-id="${p.id}">Abrir perfil →</button>${C.comparable(p)?`<button data-p-add-compare="${p.id}">Comparar +</button>`:''}</div></article>`).join('')+C.listMore(ppl.length,state.rosterLimit,ROSTER_STEP,'roster','deputados'):'<div class="empty-state"><b>Nenhum perfil encontrado.</b><p>A busca consulta os deputados desta versão.</p><button class="outline-button" data-p="clear-directory">Limpar filtros</button></div>';
  }
  function directory() {
    const filter=UF[state.rosterUF]?.[0]??(state.rosterParty==='Todos'?'':state.rosterParty);
    return `${intro('03','Representantes','Encontre um representante','Busque deputados pelo nome e abra seus perfis.')}<div class="directory-heading"><h3>Encontre um representante</h3><span>${C.all().length} deputados · ${C.span()}</span></div><div class="directory-controls"><label><span class="sr-only">Nome do representante</span><input id="roster-query" placeholder="Buscar por nome" value="${esc(state.rosterQuery)}"></label>${filter?`<button class="outline-button" data-p="clear-directory" aria-label="Limpar filtro: ${esc(filter)}">${esc(filter)} ×</button>`:''}</div><div class="directory-grid" id="directory-grid" aria-live="polite">${directoryCards()}</div>`;
  }
  C.filterDirectory=()=>{
    const section=$('#pessoas'),item=C.directorySelection;
    if(!section||!item)return;
    C.directorySelection=null;
    state.rosterQuery='';state.rosterLimit=ROSTER_STEP;
    state.rosterUF=item.kind==='uf'?item.id:'Todos';
    state.rosterParty=item.kind==='party'?item.id:'Todos';
    renderPart('pessoas',directory);
    scrollToSection('pessoas');
    $('#roster-query').focus({preventScroll:true});
  };

  const activityCache=new Map();
  const activityData=id=>{if(!activityCache.has(id))activityCache.set(id,fetch(window.ClareiaData.activityUrl(id)).then(r=>{if(!r.ok)throw new Error();return r.json();}).catch(error=>{activityCache.delete(id);throw error;}));return activityCache.get(id);};
  const shortDatePlain=value=>value?value.slice(8,10)+'/'+value.slice(5,7)+'/'+value.slice(0,4):'';
  const LIST_STEP=5,listState={bills:{limit:LIST_STEP,query:''},votes:{limit:LIST_STEP,query:''}};let activityShown=null;
  const folded=text=>String(text??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const listRows=kind=>{const q=folded(listState[kind].query).trim(),all=activityShown?activityShown[kind]:[];if(!q)return all;if(kind==='votes'&&all.some(x=>folded(x.category)===q))return all.filter(x=>folded(x.category)===q);return all.filter(x=>folded(kind==='bills'?`${x.type} ${x.number}/${x.year} ${x.summary} ${x.situation||'Situação não informada'} ${x.norm?x.norm.kind+' '+x.norm.number+'/'+x.norm.year:''}`:`${shortDatePlain(x.date)} ${x.organ} ${KIND[x.kind]||'Outro'} ${x.description} ${x.matters.join(' ')}`).includes(q)||kind==='votes'&&folded(x.category)===q);};
  function renderList(kind){const box=$(`#${kind}-rows`);if(!box||!activityShown)return;const rows=listRows(kind),shown=rows.slice(0,listState[kind].limit),noun=kind==='bills'?'projeto':'voto',query=listState[kind].query.trim();box.innerHTML=`<p class="p-small activity-count">Mostrando ${number(shown.length)} de ${number(rows.length)} ${noun}${rows.length===1?'':'s'}</p><ul class="activity-list">${shown.map(kind==='bills'?billItem:voteItem).join('')||`<li class="p-small">${query?'Nada encontrado para essa busca.':`Nenhum ${noun} nesta versão.`}</li>`}</ul>${rows.length>shown.length?`<button class="outline-button activity-more" data-p="activity-more" data-kind="${kind}">Mostrar mais ${Math.min(LIST_STEP,rows.length-shown.length)}</button>`:''}`;}
  const activitySearch=kind=>`<label class="activity-search"><span class="sr-only">Buscar ${kind==='bills'?'projetos':'votações'}</span><input id="activity-search-${kind}" type="search" autocomplete="off" placeholder="${kind==='bills'?'Buscar por número ou assunto':'Buscar por assunto, tipo ou voto'}" value="${esc(listState[kind].query)}"></label>`;
  const activityPerson=()=>state.activity&&C.person(state.activity)?state.activity:C.byTotal()[0].id;
  const activitySelect=name=>`<div class="person-pick"><label class="activity-person">Deputado${personSelect('activity-'+name,activityPerson())}</label>${personFilter('activity-'+name)}</div>`;
  const KIND={merito:'Mérito',requerimento:'Requerimento',destaque:'Emenda ou destaque',outro:'Outro'};
  const shortDate=value=>value?esc(value.slice(8,10)+'/'+value.slice(5,7)+'/'+value.slice(0,4)):'';
  function billItem(b){const role=b.proponent?(b.joint?'Proponente, em conjunto':'Proponente'):'Coautoria';return `<li class="activity-item"><div class="activity-meta"><b>${esc(b.type)} ${esc(b.number)}/${esc(b.year)}</b><span>${role}</span></div><p>${esc(b.summary)}</p><p class="activity-state">${b.norm?`Virou ${esc(b.norm.kind)} ${esc(b.norm.number)}/${esc(b.norm.year)}`:esc(b.situation||'Situação não informada')}${b.situationAt?` · situação em ${shortDate(b.situationAt)}`:''}</p><a class="p-link" href="https://www.camara.leg.br/propostas-legislativas/${encodeURIComponent(b.id)}" rel="noopener noreferrer" target="_blank">Ver na Câmara ↗︎</a></li>`;}
  function voteItem(v){const [href,text]=v.billId?[`https://www.camara.leg.br/propostas-legislativas/${encodeURIComponent(v.billId)}`,'Ver o projeto na Câmara ↗︎']:[`https://dadosabertos.camara.leg.br/api/v2/votacoes/${encodeURIComponent(v.id)}`,'Ver na fonte ↗︎'];return `<li class="activity-item"><div class="activity-meta"><b>${shortDate(v.date)} · ${esc(v.organ)}</b><span>${KIND[v.kind]||'Outro'}</span></div>${v.matters.length?`<p class="activity-matter">${v.matters.map(esc).join(', ')}</p>`:''}<p>${esc(v.description)}</p><p class="activity-state">Voto registrado: <b>${esc(v.category)}</b></p><a class="p-link" href="${href}" rel="noopener noreferrer" target="_blank">${text}</a></li>`;}
  // The sections stay in place on a change of deputy: only the finished list is swapped in, so the page never blanks.
  let activityRun=0;
  async function hydrateActivity(){
    const run=++activityRun,id=activityPerson(),person=C.person(id),official=person.officialId,info=window.ClareiaData.activitySummary(official);
    const fill=(selector,html)=>{const el=$(selector);if(el)el.innerHTML=html;};
    let data;try{data=await activityData(official);}catch{if(run!==activityRun)return;document.querySelectorAll('#bills-list,#votes-list').forEach(el=>el.removeAttribute('aria-busy'));fill('#bills-list','<p class="p-small">Lista indisponível nesta versão. Nenhum número foi estimado.</p>');fill('#votes-list','<p class="p-small">Lista indisponível nesta versão. Nenhum número foi estimado.</p>');return;}
    if(run!==activityRun)return;
    activityShown=data;
    document.querySelectorAll('#bills-list,#votes-list').forEach(el=>el.removeAttribute('aria-busy'));
    if(info?.bills){fill('#bills-list',`<div class="activity-numbers"><div><strong>${number(info.bills.proposed)}</strong><span>como proponente${info.bills.joint?`, ${number(info.bills.joint)} em conjunto`:''}</span></div><div><strong>${number(info.bills.coauthored)}</strong><span>em coautoria</span></div><div><strong>${number(info.bills.norms)}</strong><span>viraram norma</span></div></div>${activitySearch('bills')}<div id="bills-rows"></div>`);renderList('bills');}
    if(info?.votes){fill('#votes-list',`${info.votesHeld?`<p class="p-small">${number(info.votesHeld)} ${info.votesHeld === 1 ? 'voto' : 'votos'} em votações retidas para revisão não entram nos números nem na lista.</p>`:''}<div class="activity-numbers">${Object.entries(info.votes).sort((a,b)=>b[1]-a[1]).map(([c,n])=>`<div><strong>${number(n)}</strong><span>${esc(c)}</span></div>`).join('')}</div>${activitySearch('votes')}<div id="votes-rows"></div>`);renderList('votes');}
  }

  function projectSection() {
    if(window.ClareiaData.billsApproved){queueMicrotask(hydrateActivity);return `${intro('05','Atividade do mandato','Ideias em movimento.',`PL, PLP e PEC de ${window.ClareiaData.billsYears.join(', ')}. Quantidade mostra atividade, não qualidade, e não é comparada com gastos.`)}${activitySelect('bills')}<div id="bills-list" aria-live="polite"><p class="p-small" data-pending>Carregando…</p></div>`;}
    return `${intro('05','Além da quantidade','Ideias em movimento.','Apresentar um projeto é só o começo. Explore a proposta, a autoria e cada etapa do caminho.',badge('Próxima etapa'))}<div class="empty-state real-pending"><b>Projetos de lei ainda não foram coletados.</b><p>A próxima etapa traz PL, PLP e PEC da Câmara, separando autoria principal de coautoria e mostrando quais viraram lei. Nenhum número aparece aqui antes de ser conferido com a fonte oficial.</p></div>`;
  }


  function voteSection() {
    const heading = window.ClareiaData.votesApproved
      ? intro('06','O voto e seu contexto','Como decidiram?',`Votações nominais de ${window.ClareiaData.votesYears.join(', ')}. Voto registrado não é presença nem falta.`)
      : intro('06','O voto e seu contexto','Como decidiram?','O objeto da votação vem antes do placar. Veja a etapa, o texto em discussão e a participação de cada pessoa.',badge('Próxima etapa'));
    return `${heading}<aside class="key-vote-home" id="votacao-chave" aria-label="Última votação-chave" hidden data-pending></aside><div id="vote-activity">${voteActivity()}</div>`;
  }
  const presence=()=>`${intro('06','Sessões deliberativas','Presença no plenário',`Faltas sem justificativa em sessões deliberativas do plenário em <strong class="p-year">${esc(C.state.year)}</strong>. As faltas justificadas aparecem ao lado, separadas.`,'',C.landedOn('section','presenca')?'h1':'h2')}${C.attendanceRanking()}`;
  function voteActivity() {
    if(window.ClareiaData.votesApproved){queueMicrotask(hydrateActivity);return `${activitySelect('votes')}<div id="votes-list" aria-live="polite"><p class="p-small" data-pending>Carregando…</p></div>`;}
    return '<div class="empty-state real-pending"><b>Votações nominais ainda não foram coletadas.</b><p>A próxima etapa separa a votação do projeto da votação de requerimentos e destaques. Nenhum número aparece aqui antes de ser conferido com a fonte oficial.</p></div>';
  }

  let homePatrimony;
  let jumpToPatrimony=location.hash==='#dimensoes';
  function renderPatrimonyResult() {
    const deputy=C.person(state.patrimonyDeputy);
    const result=$('#patrimony-result');
    if(deputy&&result)result.innerHTML=`${C.patrimonyDeclarations(homePatrimony,deputy.officialId)}<a class="outline-button" href="${esc(C.deputyPath(deputy))}" data-action="profile" data-id="${esc(deputy.id)}">Abrir perfil ${icon('arrow')}</a>`;
  }
  async function hydratePatrimonyPanel() {
    const panel=$('#patrimony-panel');
    if(!panel)return;
    try{
      const data=await C.loadPatrimony();
      if(!panel.isConnected)return;
      const people=sortedPeople();
      const selected=C.person(state.patrimonyDeputy)??people.find(person=>data.deputies[person.officialId]?.some(row=>row.status==='declarado'))??people[0];
      if(!selected)throw new Error();
      state.patrimonyDeputy=selected.id;
      homePatrimony=data;
      panel.innerHTML=`<div class="person-pick"><label class="activity-person">Deputado${personSelect('patrimony-person',selected.id)}</label>${personFilter('patrimony-person')}</div><div id="patrimony-result" aria-live="polite"></div>`;
      renderPatrimonyResult();
      if(jumpToPatrimony){
        jumpToPatrimony=false;
        void (document.fonts?.ready??Promise.resolve()).then(()=>requestAnimationFrame(()=>{
          if(location.hash==='#dimensoes')scrollToSection('dimensoes','instant');
        }));
      }
    }catch{
      if(panel.isConnected)panel.innerHTML='<p class="records-note">Declarações indisponíveis no momento.</p>';
    }
  }
  function moreSection() {
    if(window.ClareiaData.patrimonyVersion){
      queueMicrotask(hydratePatrimonyPanel);
      return `${intro('07','Dados do TSE','Patrimônio declarado ao TSE','Consulte os valores informados nas candidaturas a deputado federal, em reais da época.')}<div class="patrimony-panel" id="patrimony-panel"><p class="records-note" role="status">Carregando declarações…</p></div>`;
    }
    return `${intro('07','Conecte as peças','Um mandato tem muitas dimensões.','Trajetória, eleições e patrimônio declarado entram nas próximas etapas. Emendas individuais já aparecem no perfil de cada deputado e na aba Emendas.')}<div class="empty-state real-pending"><b>Eleições e patrimônio ainda não foram coletados.</b><p>Essas camadas dependem de outras fontes oficiais. Os dados passam por conferência antes de aparecerem no Clareia.</p></div>`;
  }

  function events(id) { const p=C.person(id); return [
    {date:C.span().toUpperCase(),title:'Despesas publicadas',text:`Registros oficiais da cota parlamentar de ${esc(p.name)}, conferidos registro por registro.`,action:'records',value:id},
    ...(window.ClareiaData.billsApproved&&window.ClareiaData.votesApproved?[]:[{date:'PRÓXIMA ETAPA',title:'Projetos e votações',text:'Ainda não coletados. Entram quando forem conferidos com a fonte oficial.',action:'profile',value:id}])
  ]; }

  const timelineYears = () => { const list = publishedYears.map(y => Number(y.year)).filter(y => y <= latestYear).sort((a, b) => a - b); return list.length ? list : [latestYear]; };
  const timelinePromises = new Map(), timelineData = new Map();
  const dayText = value => value ? value.slice(8, 10) + '/' + value.slice(5, 7) + '/' + value.slice(0, 4) : '';
  async function buildTimeline(id) {
    const official = C.person(id).officialId, years = timelineYears(), items = [], failed = new Set();
    const same = list => (list ?? []).map(String).includes(String(official));
    await Promise.all(years.map(async year => {
      const base = D.yearBase(year);
      let index, summary;
      try { [index, summary] = await Promise.all([getJson(`${base}/index.json`), getJson(`${base}/summary.json`)]); } catch { failed.add(year); return; }
      const own = summary.people.find(q => String(q.id) === String(official)), held = own?.heldMonths ?? [];
      const jobs = [];
      if (same(index.scope.ids)) for (const month of index.scope.months) if (held.includes(month)) items.push({ type: 'gastos', sort: `${year}-${String(month).padStart(2, '0')}-99`, year, month, title: FULL_MONTHS[month - 1], lines: ['Gastos: em revisão'], held: true });
      if (same(index.scope.ids) && !same(index.withoutData)) jobs.push(getJson(`${base}/deputados/${official}/despesas.json`).then(records => {
        for (const month of index.scope.months) {
          const key = `${year}-${String(month).padStart(2, '0')}-99`;
          if (held.includes(month)) continue;
          const mine = records.filter(r => r.month === month);
          if (!mine.length) continue;
          const top = topCategoryOf(mine.map(r => ({ category: r.category, amount: r.cents })));
          const cents = mine.reduce((n, r) => n + r.cents, 0);
          items.push({ type: 'gastos', sort: key, year, month, title: FULL_MONTHS[month - 1], lines: [`Gastos: ${money(cents)}`, `Maior categoria: ${lab(top.cat)}`], cents });
        }
      }));
      if (index.attendance) jobs.push(getJson(`${base}/presenca.json`).then(data => {
        const row = data.people?.[official];
        if (!row) return;
        const t = row.totals, days = n => `${number(n)} ${n === 1 ? 'dia' : 'dias'}`;
        const text = row.held ? 'em revisão' : row.noData ? 'sem dado da Câmara' : `${days(t[3][0])} presente, ${number(t[4][0])} ${t[4][0] === 1 ? 'ausência justificada' : 'ausências justificadas'}, ${number(t[5][0])} ${t[5][0] === 1 ? 'ausência não justificada' : 'ausências não justificadas'}, de ${days(t[2][0])} com sessão`;
        items.push({ type: 'presenca', sort: `${year}-00-01`, year, title: 'Presença no plenário', lines: [text, 'A Câmara publica a presença só por ano.'] });
      }));
      for (const result of await Promise.allSettled(jobs)) if (result.status === 'rejected') failed.add(year);
    }));
    let activityFailed = false;
    if (D.billsApproved || D.votesApproved) {
      try {
        const [data, votesIndex] = await Promise.all([activityData(official), D.votesApproved ? C.loadVotesIndex().catch(() => null) : null]);
        const results = new Map((votesIndex?.votes ?? []).map(v => [v.id, v])), first = years[0];
        const inRange = year => Number(year) >= first && Number(year) <= latestYear;
        if (D.votesApproved) [...(data.votes ?? [])].filter(v => inRange(String(v.date).slice(0, 4))).sort((a, b) => b.date.localeCompare(a.date)).forEach((v, rank) => {
          const found = results.get(v.id), approved = found?.approved === '1' || found?.approved === 1 || found?.approved === true;
          items.push({ type: 'votos', sort: v.date.slice(0, 10), year: Number(v.date.slice(0, 4)), rank, title: `${dayText(v.date)} · ${v.matters?.length ? v.matters.join(', ') : v.description}`, lines: [`Voto: ${v.category}`, found ? `${approved ? 'Aprovado' : 'Rejeitado'} ${Number(found.declared?.yes ?? 0)} a ${Number(found.declared?.no ?? 0)}` : 'resultado não publicado'] });
        });
        if (D.billsApproved) [...(data.bills ?? [])].filter(b => inRange(b.year)).sort((a, b) => b.year - a.year).forEach((b, rank) => {
          items.push({ type: 'projetos', sort: `${b.year}-00-00`, year: Number(b.year), rank, title: `${b.type} ${b.number}/${b.year}`, lines: [b.summary, ...(b.situationAt ? [`situação em ${dayText(b.situationAt)}`] : [])] });
        });
      } catch { activityFailed = true; }
    }
    items.forEach((item, seq) => { item.seq = seq; });
    items.sort((a, b) => a.sort < b.sort ? 1 : a.sort > b.sort ? -1 : a.seq - b.seq);
    return { items, failed: [...failed].sort(), activityFailed };
  }
  const loadTimeline = id => {
    if (!timelinePromises.has(id)) timelinePromises.set(id, buildTimeline(id).then(data => { timelineData.set(id, data); return data; }));
    return timelinePromises.get(id);
  };
  function timeline() {
    const data = timelineData.get(state.timeline);
    if (!data) return '<p class="p-small" role="status">Carregando…</p>';
    const delta = state.favorites.has(state.timeline) ? visitDelta.get(state.timeline) : null;
    const isNew = item => Boolean(delta) && (item.type === 'gastos' ? item.year === latestYear && delta.months.includes(item.month) : item.type === 'votos' ? item.rank < delta.votes : item.type === 'projetos' ? item.rank < delta.bills : item.year === latestYear && delta.attendance);
    const rows = data.items.filter(item => state.timelineTypes.has(item.type));
    const years = new Map();
    for (const item of rows) {
      if (!years.has(item.year)) years.set(item.year, []);
      years.get(item.year).push(item);
    }
    const summary = (label, items, held = false) => {
      const parts = [label];
      if (held) {
        parts.push('em revisão');
      } else {
        const cents = items.reduce((total, item) => total + (item.type === 'gastos' && !item.held ? item.cents : 0), 0);
        const votes = items.filter(item => item.type === 'votos').length;
        const bills = items.filter(item => item.type === 'projetos').length;
        if (cents) parts.push(compact(cents));
        if (votes) parts.push(`${number(votes)} ${votes === 1 ? 'votação' : 'votações'}`);
        if (bills) parts.push(`${number(bills)} ${bills === 1 ? 'projeto' : 'projetos'}`);
      }
      return esc(parts.join(' · ')) + (items.some(isNew) ? ' <span class="follow-new">novo</span>' : '');
    };
    const html = [...years].map(([year, items], yearIndex) => {
      const monthGroups = new Map();
      for (const item of items) {
        const month = item.month ?? (item.type === 'votos' ? Number(item.sort.slice(5, 7)) || 0 : 0);
        if (!monthGroups.has(month)) monthGroups.set(month, []);
        monthGroups.get(month).push(item);
      }
      const ordered = [...monthGroups].sort(([a], [b]) => (a || 13) - (b || 13));
      const openIndex = Math.max(0, ordered.findLastIndex(([month]) => month));
      const groups = ordered.map(([month, group], monthIndex) => {
        const label = month ? FULL_MONTHS[month - 1] : 'No ano';
        group.sort((a, b) => (b.type === 'gastos') - (a.type === 'gastos') || a.sort.localeCompare(b.sort));
        const extra = Math.max(0, group.length - 5);
        const body = group.map((item, i) => `<div class="timeline-item" data-type="${item.type}"${i >= 5 ? ' hidden data-extra' : ''}><b>${esc(item.title)}${isNew(item) ? ' <span class="follow-new">novo</span>' : ''}</b>${item.lines.map(line => `<p>${esc(line)}</p>`).join('')}</div>`).join('') + (extra ? `<button type="button" class="outline-button timeline-expand" data-p="timeline-expand" aria-expanded="false">Mostrar mais ${Math.min(5, extra)}</button>` : '');
        return `<details class="timeline-month"${yearIndex === 0 && monthIndex === openIndex ? ' open' : ''}><summary>${summary(label, group, group.some(item => item.held))}</summary>${body}</details>`;
      }).join('');
      return `<details class="timeline-year-group"${yearIndex === 0 ? ' open' : ''}><summary class="timeline-year">${summary(year, items)}</summary>${groups}</details>`;
    }).join('');
    const notes = [...data.failed.map(y => `Ano ${y}: indisponível.`), ...(data.activityFailed ? ['Votações e projetos: indisponível.'] : [])];
    return `${html || '<p class="p-small">Nenhum item publicado para este filtro.</p>'}${notes.map(n => `<p class="p-small">${esc(n)}</p>`).join('')}`;
  }
  function renderTimeline() { const box = $('#timeline-list'); if (box) box.innerHTML = timeline(); }
  let timelineRun = 0;
  async function hydrateTimeline() {
    const run = ++timelineRun;
    if (!timelineData.has(state.timeline)) await loadTimeline(state.timeline);
    if (run === timelineRun) renderTimeline();
  }
  function watchTimeline() {
    const box = $('#timeline-list');
    if (!box || timelineData.has(state.timeline)) return;
    if (!('IntersectionObserver' in window) || location.hash === '#acompanhar') { hydrateTimeline(); return; }
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { watch.disconnect(); hydrateTimeline(); } }, { rootMargin: '400px 0px' });
    watch.observe(box);
  }
  const followChangeLine = changes => changes.map(c => SNAPSHOT_CHANGES[c]).join(', ');
  function followNewsList() {
    const items = [...state.favorites].map(id => [followedPerson(id), visitNews.get(id)]).filter(([p, changes]) => p && changes?.length);
    if (!items.length) return '';
    return `<div class="follow-news" aria-live="polite"><h4>Novidades desde sua última visita</h4><ul>${items.map(([p, changes]) => `<li><strong>${esc(p.name)}</strong>: ${followChangeLine(changes)}</li>`).join('')}</ul></div>`;
  }
  function followSuggestions() {
    const uf = C.state.uf;
    return C.all().filter(p => !p.noExercise && (uf === 'Brasil' || p.uf === uf)).sort(byName).slice(0, 3);
  }
  function followedProfileAttrs(p) {
    if (p.senatorId) return `href="${esc(C.senatorPath(p))}?ano=${esc(p.year)}"`;
    return `href="${esc(C.deputyPath(p) + C.yearQuery())}" data-action="profile" data-id="${esc(p.id)}"`;
  }
  function homeFollowing() {
    const count = state.favorites.size;
    const heading = '<h2 id="home-following-title" tabindex="-1">Quem você acompanha</h2>';
    if (!count) {
      return `<div class="home-following-empty"><div>${heading}<p>Acompanhe um representante e veja aqui o que mudou.</p></div>
        <div class="home-following-suggestions">${followSuggestions().map(p => `<button type="button" class="outline-button" data-p-follow="${esc(p.id)}">Acompanhar ${esc(p.name)}</button>`).join('')}</div></div>`;
    }
    return `<div class="home-following-heading">${heading}${count > 4 ? `<a href="#acompanhar">Ver todos (${count})</a>` : ''}</div>
      <div class="home-following-people">${[...state.favorites].sort((a, b) => Boolean(visitNews.get(b)?.length) - Boolean(visitNews.get(a)?.length)).slice(0, 4).map(id => {
        const p = followedPerson(id), changes = visitNews.get(id);
        return `<div class="home-following-card"><a ${followedProfileAttrs(p)}><span aria-hidden="true">${C.avatar(p)}</span><span><strong>${esc(p.name)}</strong>
          <span class="home-following-uf">${esc(p.uf ?? '')}${changes?.length ? ' <span class="follow-new">novo</span>' : ''}</span>
          <small>${changes?.length ? followChangeLine(changes) : String(id).startsWith('senador-') ? 'Abrir perfil' : 'Sem novidades desde sua última visita'}</small></span></a>${followButton(id)}</div>`;
      }).join('')}</div>`;
  }
  function savedList() {
    if (state.favorites.size) {
      return `<div class="saved-people">${[...state.favorites].map(id => {
        const p = followedPerson(id);
        const hasNews = Boolean(visitNews.get(id)?.length);
        const content = `<b>${esc(p.name)}${hasNews ? ' <span class="follow-new">novo</span>' : ''}</b><small>${esc([p.uf, p.ufNote].filter(Boolean).join(' · '))} · abrir perfil</small>`;
        const profile = p.senatorId ? `<a ${followedProfileAttrs(p)}>${content}</a>` : `<button data-action="profile" data-id="${esc(id)}">${content}</button>`;
        return `<div>${C.avatar(p)}${profile}${followButton(id)}</div>`;
      }).join('')}</div>`;
    }
    const uf = C.state.uf;
    const where = uf === 'Brasil' ? 'do Brasil' : `de ${esc(uf)} (${esc(UF[uf]?.[0] ?? uf)})`;
    const suggestions = followSuggestions();
    return `<div class="saved-empty"><span class="saved-orbit" aria-hidden="true">+</span><h3>Comece por uma pessoa.</h3><p>Salve um perfil e volte para explorar sua atividade.${suggestions.length ? ` Sugestões de deputados ${where}:` : ''}</p>${suggestions.length ? `<div class="saved-suggestions">${suggestions.map(p => `<button type="button" class="outline-button" data-p-follow="${esc(p.id)}">Acompanhar ${esc(p.name)} +</button>`).join('')}</div>` : ''}</div>`;
  }
  function following() {
    queueMicrotask(watchTimeline);
    const span = timelineYears(), filters = [['gastos', 'Gastos'], ['votos', 'Votações'], ['projetos', 'Projetos'], ['presenca', 'Presença']];
    return `${intro('08','A política continua','Acompanhe o que muda.','Construa sua própria lista de acompanhamento. Os favoritos ficam salvos apenas neste navegador.')}<div class="following-grid"><div class="timeline-panel"><div class="timeline-heading"><h3>Linha do tempo do mandato</h3><label class="sr-only" for="timeline-person">Pessoa da linha do tempo</label>${personSelect('timeline-person',state.timeline,'timeline')}${personFilter('timeline-person')}</div><div class="timeline-filter" role="group" aria-label="Tipo de item">${filters.map(([type, text]) => `<button type="button" data-p="timeline-type" data-type="${type}" aria-pressed="${state.timelineTypes.has(type)}">${text}</button>`).join('')}</div><div class="timeline" id="timeline-list" aria-live="polite">${timeline()}</div><p class="p-small">Histórico publicado de ${span[0]} a ${span.at(-1)}, do mais recente ao mais antigo.</p></div><aside class="saved-panel"><div class="saved-heading"><h3>Meu acompanhamento</h3><span>${state.favorites.size}</span></div>${followNewsList()}<div id="saved-list">${savedList()}</div><button class="outline-button weekly-button" data-p="brief" ${!state.favorites.size?'disabled':''}>Abrir resumo dos acompanhados ${icon('arrow')}</button><p class="p-small">Sem cadastro. Nenhum e-mail ou alerta externo é enviado.</p><p class="p-small">Quer receber o que mudou toda semana? <a href="https://clareiaorg.substack.com" target="_blank" rel="noopener">Assine o resumo do Projeto Clareia</a></p></aside></div>`;
  }
  function closing() {
    return `<div class="closing-top">${label('09','A sua próxima pergunta')}<h2>Curiosidade é <br>um bom começo.</h2><p>Você não precisa conhecer o vocabulário do Congresso. <br>Comece com uma pergunta. Termine nos registros.</p><div class="closing-questions">${['Quem mais gastou por mês?',`Compare ${C.byTotal()[0].name.split(' ')[0]} e ${C.byTotal()[1].name.split(' ')[0]}`,'Quem gastou menos?'].map(q=>`<button data-question="${esc(q)}">${esc(q)}${icon('arrow')}</button>`).join('')}</div></div><div class="trust-row"><div><span>01</span><h3>Fonte à vista</h3><p>Cada número tem um caminho até os registros.</p></div><div><span>02</span><h3>Contexto primeiro</h3><p>Período, cobertura e definição acompanham a comparação.</p></div><div><span>03</span><h3>Limites explícitos</h3><p>Ausência de dados nunca vira zero ou uma resposta inventada.</p></div></div><button class="p-link" data-action="methodology">Conheça a metodologia ${ext()}</button>`;
  }
  const sections = [['panorama',overview],['despesas',spending],['atlas',atlas],['pessoas',directory],['comparacao',comparison],['projetos',projectSection],['votacoes',voteSection],...(window.ClareiaData.attendanceVersion?[['presenca',presence]]:[]),['dimensoes',moreSection],['acompanhar',following],['perguntar',closing]];
  const isCollapsible = id => id !== 'panorama' && id !== 'perguntar';
  const sectionToggleLabel = open => open ? 'Recolher seção' : 'Ver seção';
  function wrapSectionBody(section) {
    const heading = section.firstElementChild;
    const open = section.classList.contains('is-open');
    const body = document.createElement('div');
    body.className = 'p-section-body';
    body.id = `${section.id}-body`;
    while (heading.nextSibling) body.append(heading.nextSibling);
    heading.insertAdjacentHTML('afterend', `<button type="button" class="outline-button p-section-toggle" data-p="toggle-section" aria-expanded="${open}" aria-controls="${body.id}">${sectionToggleLabel(open)}</button>`);
    section.append(body);
  }
  function setSectionOpen(section, open) {
    const button = section.querySelector('.p-section-toggle');
    if (!button) return;
    section.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.textContent = sectionToggleLabel(open);
  }
  function scrollToSection(id, behavior) {
    const target = document.getElementById(id);
    const section = target?.closest('#rankings,.p-section');
    if (!section) return false;
    setSectionOpen(section, true);
    target.scrollIntoView({block:'start',behavior});
    return true;
  }
  function scrollToHash() {
    if (location.hash) scrollToSection(location.hash.slice(1));
  }
  // On load, sections above the target still grow after the first scroll (desktop renders them open), so keep it anchored until the page settles or the reader scrolls.
  function landOnSection(id) {
    if (!scrollToSection(id, 'instant')) return false;
    const target = document.getElementById(id);
    const main = $('#main');
    if (!main || typeof ResizeObserver === 'undefined') return true;
    const observer = new ResizeObserver(() => target.scrollIntoView({block:'start',behavior:'instant'}));
    const stop = () => { observer.disconnect(); clearTimeout(timer); for (const type of ['wheel','touchstart','keydown','pointerdown']) removeEventListener(type, stop); };
    const timer = setTimeout(stop, 4000);
    for (const type of ['wheel','touchstart','keydown','pointerdown']) addEventListener(type, stop, {passive:true});
    observer.observe(main);
    return true;
  }
  function fillFooter() {
    const senado=C.state.house==='senado', period=senado?C.senatorPeriod:C.span();
    const disclaimer=senado?`Dados oficiais do Senado Federal${period?` (CEAPS), ${period}`:''}`:`Dados oficiais da Câmara dos Deputados, ${period}.`;
    if($('.footer-disclaimer p')?.textContent===disclaimer)return;
    $('.footer').innerHTML=`<div class="footer-brand"><span class="logo">${C.logo}</span><p>Entenda. Confira. Acompanhe.<svg class="festive-tree" viewBox="0 0 12 16" aria-hidden="true"><path d="M6 0 11 7H8.5L12 12H0l3.5-5H1z" fill="#2f7d4f"/><rect x="5" y="12" width="2" height="3" fill="#8a5a3b"/><circle cx="6" cy="1" r="1" fill="#e8b341"/></svg></p><p><a href="mailto:contato@clareia.org">contato@clareia.org</a></p></div><div class="footer-links"><a href="#despesas">Gastos por categoria</a><a href="#comparacao">Comparar</a><a href="/sobre">Sobre</a><a href="/correcoes">Correções</a><a href="/metodologia">Metodologia</a><a href="/perguntas">Perguntas frequentes</a><a href="/dados-abertos">Dados abertos</a><a href="/apoie">Apoie o projeto</a><a href="https://clareiaorg.substack.com" target="_blank" rel="noopener">Resumo semanal por e-mail</a><a href="https://www.instagram.com/clareiaorg/" target="_blank" rel="noopener">Instagram</a><button data-p="coverage">Cobertura desta versão</button><button data-p="reset-saved">Apagar favoritos locais</button></div><div class="footer-disclaimer">${period?`<span>Versão ${esc(period)}</span>`:''}<p>${esc(disclaimer)}</p><button data-p="top">Voltar ao topo ↑</button></div>`;
  }
  let syncKeyVote, clearKeyVote;
  function renderKeyVoteHome(votes) {
    clearKeyVote?.();
    syncKeyVote = clearKeyVote = undefined;
    const box = $('#votacao-chave');
    if (!box) return;
    box.removeAttribute('data-pending');
    box.removeAttribute('role');
    box.removeAttribute('aria-roledescription');
    box.removeAttribute('aria-live');
    box.setAttribute('aria-label', 'Última votação-chave');
    const count = votes.length, carousel = count > 1;
    box.hidden = !count || C.state.house === 'senado';
    if (!count) { box.innerHTML = ''; return; }
    const allVotes = '<a class="text-button" href="/votacoes" data-action="votacoes">Todas as votações →</a>';
    const cards = votes.map((v, i) => {
      const context = C.voteContext(v);
      return `<div class="key-vote-home-inner${carousel ? ' key-vote-slide' : ''}"${i ? ' inert aria-hidden="true"' : ''}>
      <div class="key-vote-info"><p class="p-kicker">${carousel ? 'Votações-chave' : 'Última votação-chave'}</p>${C.voteHeadingMarkup(v, 'p', 'key-vote-title')}<p class="key-vote-meta">${esc(C.day(v.date))} · ${esc(C.voteResult(v))}</p>${C.voteMajorityNote(v) ? `<p class="vote-majority-note">${esc(C.voteMajorityNote(v))}</p>` : ''}${context ? `<p class="vote-context">${esc(context)}</p>` : ''}</div>
      ${carousel ? C.votePollMarkup(`home-${i}`, true) : C.votePollMarkup('home')}
      <div class="key-vote-actions"><a class="outline-button" href="/votacao/${esc(v.id)}" data-action="votacao" data-vote-id="${esc(v.id)}">Ver votação por partido ${icon('arrow')}</a>${carousel ? '' : allVotes}</div>
    </div>`;
    }).join('');
    box.innerHTML = carousel ? `<div class="key-vote-slides">${cards}</div>
      <div class="key-vote-controls">
        <div class="key-vote-pager">
          <button type="button" class="key-vote-step key-vote-prev" data-step="-1" aria-label="Votação anterior">${icon('arrow')}</button>
          ${votes.map((_, i) => `<button type="button" data-slide="${i}" aria-label="Ir para a votação ${i + 1} de ${count}"${i === 0 ? ' aria-current="true"' : ''}><span aria-hidden="true"></span></button>`).join('')}
          <button type="button" class="key-vote-step" data-step="1" aria-label="Próxima votação">${icon('arrow')}</button>
          <span class="key-vote-counter sr-only">1/${count}</span>
        </div>${allVotes}
      </div>` : cards;

    const listeners = new AbortController(), options = {signal: listeners.signal};
    const polls = box.querySelectorAll('.visitor-poll'), mounted = new Set();
    let current = 0, timer;
    clearKeyVote = () => { clearInterval(timer); listeners.abort(); };
    // Content above the card (images, the poll) can still shift the page, so the anchor is scrolled again once it settles.
    const anchor = () => { if (!box.hidden && location.hash === '#votacao-chave') scrollToSection('votacao-chave','instant'); };
    const mountCurrent = () => {
      if (box.hidden || mounted.has(current)) return;
      mounted.add(current);
      const mountedPoll = C.mountVotePoll(polls[current], votes[current].id);
      if (current === 0) void Promise.resolve(mountedPoll).finally(() => { if (!options.signal.aborted && current === 0) anchor(); });
    };
    anchor();
    if (document.readyState !== 'complete') addEventListener('load', anchor, {...options, once:true});
    syncKeyVote = mountCurrent;
    if (carousel) {
      box.setAttribute('role', 'region');
      box.setAttribute('aria-roledescription', 'carrossel');
      box.setAttribute('aria-label', 'Votações-chave');
      const slides = box.querySelectorAll('.key-vote-slide'), dots = box.querySelectorAll('[data-slide]');
      const counter = box.querySelector('.key-vote-counter');
      const show = index => {
        slides[current].inert = true;
        slides[current].setAttribute('aria-hidden', 'true');
        dots[current].removeAttribute('aria-current');
        current = (index + count) % count;
        slides[current].inert = false;
        slides[current].removeAttribute('aria-hidden');
        dots[current].setAttribute('aria-current', 'true');
        counter.textContent = `${current + 1}/${count}`;
        mountCurrent();
      };
      let hovered = box.matches(':hover'), focused = box.contains(document.activeElement);
      const syncAutoplay = () => {
        const active = ClareiaKeyVotes.shouldAutoplay({hovered, focused, hidden: box.hidden || document.hidden, reducedMotion: reduced.matches, count});
        box.setAttribute('aria-live', active ? 'off' : 'polite');
        if (active) timer ??= setInterval(() => show(current + 1), 4500);
        else { clearInterval(timer); timer = undefined; }
      };
      box.addEventListener('mouseenter', () => { hovered = true; syncAutoplay(); }, options);
      box.addEventListener('mouseleave', () => { hovered = false; syncAutoplay(); }, options);
      box.addEventListener('focusin', () => { focused = true; syncAutoplay(); }, options);
      box.addEventListener('focusout', e => { focused = box.contains(e.relatedTarget); syncAutoplay(); }, options);
      box.querySelector('.key-vote-controls').addEventListener('click', e => {
        const button = e.target.closest('button');
        if (button && !box.hidden) show(button.dataset.slide !== undefined ? Number(button.dataset.slide) : current + Number(button.dataset.step));
      }, options);
      document.addEventListener('visibilitychange', syncAutoplay, options);
      reduced.addEventListener('change', syncAutoplay, options);
      syncKeyVote = () => {
        hovered = box.matches(':hover');
        focused = box.contains(document.activeElement);
        syncAutoplay();
        mountCurrent();
      };
    }
    syncKeyVote();
  }
  function hydrateKeyVote() {
    C.loadVotesIndex().then(({votes}) => renderKeyVoteHome(ClareiaKeyVotes.pick(votes, C.isSafeVoteId)), () => renderKeyVoteHome([]));
  }
  const newsTopics = {
    votacao: {label: 'Votação', icon: 'm7 10 4-7 6 4-2 3m-9 0h12l3 5v6H3v-6zM3 15h18m-12-3h6', link: ['/votacoes', 'Ver votações']},
    projeto: {label: 'Projeto', icon: 'M5 3h9l5 5v13H5zM14 3v5h5M8 12h8m-8 4h8', link: ['#projetos', 'Ver projetos']},
    'gastos-emendas': {label: 'Gastos e emendas', icon: 'M2 6h20v12H2zM5 12h1m12 0h1M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0z', link: ['#despesas', 'Ver gastos']},
    agenda: {label: 'Agenda', icon: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 4h2m4 0h2m-8 3h2'},
    parlamentares: {label: 'Parlamentares', icon: 'M14 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM2 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M17 4a4 4 0 0 1 0 8m2 2a5 5 0 0 1 3 5v2'},
    politica: {label: 'Política', icon: 'M3 9l9-5 9 5H3zM6 12v5m6-5v5m6-5v5M3 20h18'},
    justica: {label: 'Justiça', icon: 'M12 3v18M8 21h8M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z'},
  };
  const newsMaxAge = 72 * 3600e3;
  const newsAge = timestamp => {
    const age = Math.max(0, Date.now() - Date.parse(timestamp));
    return age < 3600e3 ? `${Math.max(1, Math.floor(age / 60e3))} min` : `${Math.floor(age / 3600e3)} h`;
  };
  const newsIcon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const newsPause = newsIcon('M9 5v14m6-14v14');
  const newsPlay = newsIcon('m9 5 11 7-11 7z');
  let newsRequest, newsFeed, syncNewsCarousel;

  function syncNews() {
    const band = $('#home-following');
    if (!band) return;
    const route = C.parseRoute(location.pathname);
    band.hidden = Boolean(route && route.type !== 'estado');
    const box = $('#em-pauta');
    const onHome = !route && location.hash !== '#acompanhar' && C.state.house !== 'senado';
    const visible = Boolean(onHome && newsFeed && Date.now() - Date.parse(newsFeed.generatedAt) <= newsMaxAge);
    if (box) {
      const visibilityChanged = box.hidden === visible;
      if (visibilityChanged) {
        box.hidden = !visible;
        $('.section-dock a[href="#em-pauta"]').hidden = !visible;
        syncDockFade();
        spySections();
      }
      if (visible) box.querySelector('.news-age').textContent = newsAge(newsFeed.generatedAt);
      syncNewsCarousel(visibilityChanged && visible);
    } else if (visible) {
      renderNews(band, newsFeed);
      const votesLink = $('.section-dock a[href="#votacoes"]');
      if (votesLink) votesLink.insertAdjacentHTML('beforebegin', '<a href="#em-pauta">Em pauta</a>');
      else $('.section-dock').insertAdjacentHTML('afterbegin', '<a href="#em-pauta">Em pauta</a>');
      syncDockFade();
      spySections();
      if (location.hash === '#em-pauta') landOnSection('em-pauta');
    } else if (onHome && !newsRequest) {
      newsRequest = getJson('/news.json').then(feed => {
        if (typeof feed?.generatedAt !== 'string' || !Number.isFinite(Date.parse(feed.generatedAt)) || !Array.isArray(feed.items)) return;
        const items = feed.items.filter(item => item && typeof item.topic === 'string' && Object.hasOwn(newsTopics, item.topic)
          && typeof item.title === 'string' && typeof item.url === 'string' && item.url.startsWith('https://')
          && typeof item.publishedAt === 'string' && Number.isFinite(Date.parse(item.publishedAt))
          && Array.isArray(item.outlets) && item.outlets.every(outlet => typeof outlet === 'string') && new Set(item.outlets).size >= 2).slice(0, 6);
        if (items.length < 2 || Date.now() - Date.parse(feed.generatedAt) > newsMaxAge) return;
        newsFeed = {generatedAt: feed.generatedAt, items};
        const expiresIn = Date.parse(feed.generatedAt) + newsMaxAge - Date.now() + 1;
        if (expiresIn <= 2 ** 31 - 1) setTimeout(syncNews, expiresIn);
        syncNews();
      }).catch(() => {});
    }
  }

  function renderNews(band, {generatedAt, items}) {
    const count = items.length;
    const votes = $('#votacoes');
    (votes ?? band).insertAdjacentHTML(votes ? 'beforebegin' : 'afterend', `<section id="em-pauta" class="p-section" aria-label="Em pauta" aria-roledescription="carrossel">
      <div class="p-section-intro"><div><p class="p-kicker"><i class="news-live" aria-hidden="true"></i>Em pauta · atualizado há <b class="news-age">${esc(newsAge(generatedAt))}</b></p>
      <h2>O que está em pauta na política brasileira.</h2></div></div>
      <div class="news-track">${items.map((item, i) => {
        const {label, icon: topicIcon, link} = newsTopics[item.topic];
        const total = item.outlets.length;
        return `<article class="news-card" data-topic="${esc(item.topic)}" role="group" aria-roledescription="item" aria-label="${i + 1} de ${count}">
          <div class="news-card-block">
            <i class="news-progress" aria-hidden="true"></i>
            <div class="news-card-top"><span aria-hidden="true">0${i + 1}</span><span class="news-topic">${label}</span></div>
            ${newsIcon(topicIcon)}
          </div>
          <div class="news-card-body">
            <h3><a class="news-article" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(item.title)}</span></a></h3>
            <div class="news-card-meta"><span class="news-outlet">${esc(item.outlets[0])} +${esc(total - 1)}</span>
            <p>${esc(total)} veículos · há ${esc(newsAge(item.publishedAt))}</p></div>
            ${link ? `<a class="news-secondary" href="${link[0]}">${link[1]} ${icon('arrow')}</a>` : ''}
          </div>
        </article>`;
      }).join('')}</div>
      <div class="news-controls">
        <button type="button" class="news-step" data-step="-1" aria-label="Anterior">${newsIcon('m15 6-6 6 6 6')}</button>
        <div class="news-dots">${items.map((_, i) => `<button type="button" data-news-index="${i}" aria-label="Ir para o item ${i + 1} de ${count}"><i aria-hidden="true"></i></button>`).join('')}</div>
        <button type="button" class="news-pause" aria-label="Pausar">${newsPause}</button>
        <button type="button" class="news-step" data-step="1" aria-label="Próxima">${newsIcon('m9 6 6 6-6 6')}</button>
      </div>
      <div class="news-footer"><p>Mostramos fatos noticiados por pelo menos 2 veículos nas últimas 72 h. Títulos como o veículo publicou; o link leva à matéria original.</p>
      <button type="button" class="text-button news-method">Como escolhemos</button></div>
      <p class="sr-only news-status" aria-live="polite" aria-atomic="true"></p>
    </section>`);

    const box = $('#em-pauta'), track = box.querySelector('.news-track');
    const cards = [...track.children], dots = [...box.querySelectorAll('[data-news-index]')];
    const status = box.querySelector('.news-status'), pause = box.querySelector('.news-pause');
    const phone = matchMedia('(max-width: 900px)');
    let current = 0, paused = false, hovered = box.matches(':hover');
    let focused = box.contains(document.activeElement), pointer = null, settle;
    const syncPlayback = () => {
      box.classList.toggle('is-running', !paused && !hovered && !focused && pointer === null && !settle
        && !box.hidden && !document.hidden && !reduced.matches);
    };
    const mark = index => {
      cards[current].classList.remove('is-active');
      dots[current].removeAttribute('aria-current');
      current = index;
      cards[current].classList.add('is-active');
      dots[current].setAttribute('aria-current', 'true');
    };
    const offset = card => card.offsetLeft - cards[0].offsetLeft;
    const go = (index, announce = false) => {
      const next = (index + count) % count;
      if (phone.matches) {
        const wrap = Math.abs(next - current) > 1 && !announce;
        track.scrollTo({left: offset(cards[next]), behavior: reduced.matches || wrap ? 'instant' : 'smooth'});
      }
      if (next !== current) mark(next);
      if (announce) status.innerHTML = `Item ${next + 1} de ${count}. ${esc(items[next].title)}`;
    };

    mark(0);
    syncNewsCarousel = align => {
      if (align && phone.matches) track.scrollTo({left: offset(cards[current]), behavior: 'instant'});
      hovered = box.matches(':hover');
      focused = box.contains(document.activeElement);
      syncPlayback();
    };
    box.addEventListener('animationend', e => {
      if (e.target === cards[current].querySelector('.news-progress') && box.classList.contains('is-running')) go(current + 1);
    });
    box.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hovered = true; syncPlayback(); } });
    box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hovered = false; syncPlayback(); } });
    box.addEventListener('focusin', () => { focused = true; syncPlayback(); });
    box.addEventListener('focusout', e => { focused = box.contains(e.relatedTarget); syncPlayback(); });
    track.addEventListener('pointerdown', e => { if (phone.matches) { pointer = e.pointerId; syncPlayback(); } });
    const releasePointer = e => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      syncPlayback();
    };
    addEventListener('pointerup', releasePointer);
    addEventListener('pointercancel', releasePointer);
    track.addEventListener('scroll', () => {
      if (!phone.matches || box.hidden) return;
      clearTimeout(settle);
      settle = setTimeout(() => {
        settle = undefined;
        if (phone.matches && !box.hidden) {
          const nearest = cards.reduce((best, card, i) =>
            Math.abs(offset(card) - track.scrollLeft) < Math.abs(offset(cards[best]) - track.scrollLeft) ? i : best, current);
          if (nearest !== current) mark(nearest);
        }
        syncPlayback();
      }, 140);
      syncPlayback();
    }, {passive: true});
    phone.addEventListener('change', () => {
      if (phone.matches && !box.hidden) track.scrollTo({left: offset(cards[current]), behavior: 'instant'});
    });
    box.querySelector('.news-controls').addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button === pause) {
        paused = !paused;
        pause.setAttribute('aria-label', paused ? 'Retomar' : 'Pausar');
        pause.innerHTML = paused ? newsPlay : newsPause;
        syncPlayback();
      } else {
        go(button.dataset.newsIndex === undefined ? current + Number(button.dataset.step) : Number(button.dataset.newsIndex), true);
      }
    });
    box.querySelector('.news-method').addEventListener('click', () => C.showDialog('Como escolhemos', `<div class="text-content">
      <p>Lemos os feeds RSS públicos de 11 veículos: Agência Câmara, Agência Senado, Agência Brasil, Folha, Estadão, G1, UOL, Poder360, piauí, CNN Brasil e Metrópoles.</p>
      <p>Agrupamos manchetes sobre o mesmo fato e só mostramos fatos cobertos por pelo menos 2 veículos diferentes nas últimas 72 h.</p>
      <p>Regras de palavras-chave selecionam assuntos do Congresso e da política brasileira. Mostramos até dois fatos por tema. Nunca vinculamos notícias a perfis de deputados ou senadores.</p>
    </div>`));
    reduced.addEventListener('change', syncPlayback);
    document.addEventListener('visibilitychange', syncNews);
    syncPlayback();
  }
  function syncDockFade() {
    const dock=$('.section-dock');
    if(!dock||dock.hidden)return;
    dock.classList.toggle('is-end',dock.scrollLeft+dock.clientWidth>=dock.scrollWidth-2);
    dock.classList.toggle('is-start',dock.scrollLeft<=2);
  }
  async function mount() {
    const main=$('#main');
    const { uf, category } = C.state;
    const spendingHTML = spending();
    // Yield between aggregating expenses and building the portal DOM.
    await new Promise(resolve => setTimeout(resolve, 0));
    $('.editorial-hero').insertAdjacentHTML('afterend', `<section id="home-following" aria-labelledby="home-following-title" hidden>${homeFollowing()}</section>`);
    main.insertAdjacentHTML('afterbegin',`<div class="page-progress" aria-hidden="true"><i></i></div><nav class="section-dock is-start" aria-label="Seções da página"><button type="button" class="dock-back" aria-hidden="true" tabindex="-1">‹</button><a href="/rankings">Rankings</a><a href="#despesas">${editorial?'Gastos':'Despesas'}</a><a href="#atlas">Mapa</a>${editorial?'':'<a href="#comparacao">Comparar</a>'}<a href="#projetos">Projetos</a><a href="#votacoes">Votações</a>${window.ClareiaData.attendanceVersion?'<a href="/presenca">Presença</a>':''}<a href="#acompanhar" class="follow-nav">Acompanhar <span class="follow-count" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 6.9 4.5c2.1 0 3.6 1.2 5.1 3 1.5-1.8 3-3 5.1-3 3.5 0 5.5 3.5 4.2 6.8-1.8 4.6-9.3 9.2-9.3 9.2Z"/></svg><span id="saved-count">${state.favorites.size||''}</span></span></a><button type="button" id="dock-filter" class="dock-filter" data-action="reset" hidden></button><button type="button" class="dock-more" aria-hidden="true" tabindex="-1">›</button></nav>`);
    $('.section-dock')?.addEventListener('scroll',syncDockFade,{passive:true});
    $('.dock-more')?.addEventListener('click',e=>{const d=e.currentTarget.parentElement;d.scrollBy({left:d.clientWidth*.6,behavior:reduced.matches?'auto':'smooth'});});
    $('.dock-back')?.addEventListener('click',e=>e.currentTarget.parentElement.scrollTo({left:0,behavior:reduced.matches?'auto':'smooth'}));
    C.scopeChip();
    main.insertAdjacentHTML('beforeend',`<div class="full-portal">${sections.map(([id,render])=>{
      const html = id === 'despesas' && C.state.uf === uf && C.state.category === category ? spendingHTML : render();
      return `<section class="p-section${isCollapsible(id)?' is-collapsible':''}" id="${id}">${html}</section>`;
    }).join('')}</div>`);
    document.querySelectorAll('.full-portal > .is-collapsible').forEach(wrapSectionBody);
    C.scrollToSection = scrollToSection;
    C.landOnSection = landOnSection;
    if([...state.favorites].some(id => !savedSenators.has(id))||read(VISIT_KEY,null))initVisitNews().then(ok=>{renderPart('home-following',homeFollowing);renderPart('acompanhar',following);watchMotion();if(ok)recordVisit();});
    hydrateKeyVote();
    fillFooter();
    document.body.insertAdjacentHTML('beforeend',`<button class="assistant-launcher" data-p="assistant" aria-label="${editorial?'Fazer uma pergunta':'Abrir assistente de investigação'}"><img class="assistant-spark" src="/icon.svg" alt="" width="24" height="24"><span>${editorial?'Fazer uma pergunta':'Pergunte ao Clareia'}</span>${icon('arrow')}</button>`);
    document.body.dataset.motion=state.motion?'on':'off';
    watchMotion();
    watchedSvg = $('.linked-lines');
    if (watchedSvg) chartWatch.observe(watchedSvg);
    requestAnimationFrame(() => setTimeout(() => { spySections(); syncDockFade(); }, 0));
  }
  let observer;
  function watchMotion() {
    observer?.disconnect();
    document.querySelectorAll('.p-stat,.p-panel,.dossier-card,.project-card,.vote-card,.timeline-event,.p-section-intro').forEach(el=>el.classList.add('p-reveal'));
    if (!state.motion) { document.querySelectorAll('.p-reveal').forEach(el=>el.classList.add('is-visible')); return; }
    observer=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{if(isIntersecting){target.classList.add('is-visible');if(target.matches('.p-stat'))animateCounter(target);observer.unobserve(target);}}),{threshold:.08});
    document.querySelectorAll('.p-reveal:not(.is-visible)').forEach(el=>observer.observe(el));
  }
  // The count-up is visual only: each button carries the final value in aria-label.
  function animateCounter(el) { const target=el.querySelector('[data-counter]');if(!target)return;const value=+target.dataset.counter,start=performance.now();target.textContent=target.dataset.format==='money'?compact(value):number(value);target.style.display='inline-block';target.style.minWidth=target.getBoundingClientRect().width+'px';function frame(now){if(!target.isConnected)return;const t=Math.min(1,(now-start)/700),n=Math.round(value*(1-Math.pow(1-t,3)));target.textContent=target.dataset.format==='money'?compact(n):number(n);if(t<1&&state.motion)requestAnimationFrame(frame);else{target.textContent=target.dataset.format==='money'?compact(value):number(value);target.style.display=target.style.minWidth='';}}requestAnimationFrame(frame); }
  // Position-based spy: the current section is the last one whose top has passed 35% of the viewport; none above the first.
  let spiedSection=null;
  function spySections() {
    const line=innerHeight*.35; let cur=null;
    document.querySelectorAll('#rankings,.p-section:not([hidden])').forEach(el=>{if(el.getBoundingClientRect().top<=line)cur=el.id;});
    document.querySelectorAll('.section-dock a').forEach(a=>{const on=(a.hash?a.hash.slice(1):a.pathname.slice(1))===cur;a.classList.toggle('current',on);if(on)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});
    // The dock scrolls sideways on phones: keep the current section's link in view, not under an arrow.
    const dock=$('.section-dock'),a=dock?.querySelector('a.current');
    if(a&&cur!==spiedSection&&dock.scrollWidth>dock.clientWidth)dock.scrollTo({left:a.offsetLeft-(dock.clientWidth-a.offsetWidth)/2});
    spiedSection=cur;
  }
  // Each point gets a 44px square hit area in screen pixels (the SVG is scaled), trimmed at the midpoint to the nearest other point so areas never overlap.
  let watchedSvg=null;
  const chartWatch=new ResizeObserver(()=>fitChartHits());
  function fitChartHits() {
    const svg=$('.linked-lines');
    // Observing again on every call would re-fire the first notification, which calls this function again, forever.
    if(svg!==watchedSvg){chartWatch.disconnect();watchedSvg=svg;if(svg)chartWatch.observe(svg);}
    if(!svg)return;
    const scale=svg.getBoundingClientRect().width/760;
    if(!scale)return;
    const pts=[...svg.querySelectorAll('.chart-point')].map(g=>({g,x:+g.dataset.cx*scale,y:+g.dataset.cy*scale}));
    for(const p of pts){
      const room={l:44,r:44,t:44,b:44};
      for(const o of pts){
        if(o===p)continue;
        const dx=o.x-p.x,dy=o.y-p.y;
        if(Math.max(Math.abs(dx),Math.abs(dy))>=22)continue;
        if(Math.abs(dx)>=Math.abs(dy))room[dx>=0?'r':'l']=Math.min(room[dx>=0?'r':'l'],Math.abs(dx));
        else room[dy>=0?'b':'t']=Math.min(room[dy>=0?'b':'t'],Math.abs(dy));
      }
      const cx=+p.g.dataset.cx,cy=+p.g.dataset.cy,r=p.g.querySelector('.chart-hit'),l=Math.min(22,room.l/2)/scale,rt=Math.min(22,room.r/2)/scale,t=Math.min(22,room.t/2)/scale,b=Math.min(22,room.b/2)/scale;
      r.setAttribute('x',cx-l);r.setAttribute('y',cy-t);r.setAttribute('width',l+rt);r.setAttribute('height',t+b);
    }
  }
  function renderPart(id,render) {
    const el=$('#'+id);
    if(el){
      el.innerHTML=render();
      if(el.matches?.('.is-collapsible'))wrapSectionBody(el);
    }
    if(id==='comparacao')fitChartHits();
  }
  function updateSpending() {
    // Keep the actual range input mounted so dragging retains pointer capture.
    const temp=document.createElement('div');temp.innerHTML=spending();
    for(const selector of ['.donut-panel','.p-mini-bars','.supplier-list','.supplier-more', ...(editorial?['.category-focus']:[])]) $('#despesas '+selector).innerHTML=temp.querySelector(selector).innerHTML;
    $('#despesas .spend-scope').textContent=temp.querySelector('.spend-scope').textContent;
    $('#despesas output')&&($('#despesas output').textContent=rangeText());
    $('#spend-range')?.setAttribute('aria-valuetext',rangeValueText());
  }
  function updateAll() {
    syncHouse();
    renderPart('home-following',homeFollowing);
    if(C.state.house==='senado')return;
    for(const [id,render] of sections){
      if(id==='votacoes')renderPart('vote-activity',voteActivity);
      else renderPart(id,render);
    }
    watchMotion();
  }
  function updateFollowCount() {
    const count = $('#saved-count'), n = state.favorites.size;
    if (!count) return;
    const changed = count.textContent !== String(n || '');
    count.textContent = n || '';
    const link = count.closest('a');
    link.setAttribute('aria-label', n ? `Acompanhar: ${n} representante${n === 1 ? '' : 's'} acompanhado${n === 1 ? '' : 's'}` : 'Acompanhar representantes');
    if (changed && n && state.motion && !reduced.matches) count.parentElement.animate(
      [{ transform: 'scale(.85)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
      { duration: 260, easing: 'ease-out' }
    );
    if (changed) syncDockFade();
  }
  function updateSaved() {
    renderPart('home-following', homeFollowing);
    renderPart('acompanhar', following);
    updateFollowCount();
    document.querySelectorAll('.follow-button[data-p-follow]').forEach(button => {
      const id = button.dataset.pFollow, on = state.favorites.has(id);
      button.setAttribute('aria-pressed', on);
      button.classList.toggle('is-following', on);
      if (button.lastChild?.nodeType === Node.TEXT_NODE) button.lastChild.textContent = on ? 'Acompanhando' : 'Acompanhar';
      button.setAttribute('aria-label', (on ? 'Deixar de acompanhar ' : 'Acompanhar ') + followedPerson(id).name);
    });
    watchMotion();
  }
  function focusMatch(selector) { $(selector)?.focus({preventScroll:true}); }
  // The dialog starts from the summary totals, one row per deputy; a deputy's records file is fetched only when that row is opened.
  const EVIDENCE_STEP=10;
  let evidence=null;
  const atMonth=(month,fn)=>{const before=state.month;state.month=month;try{return fn();}finally{state.month=before;}};
  function expenseEvidence(category,supplier,month=state.month,keep=false) {
    return atMonth(month,()=>{
      const keepCategory=C.state.category,match=r=>r.month<month&&(!category||r.category===category)&&(!supplier||r.supplier===supplier);
      const rows=scopePeople().map(p=>{const cells=C.cells(p).filter(match);return {p,count:C.count(cells),total:C.sum(cells)};}).filter(x=>x.count).sort((a,b)=>b.total-a.total||a.p.name.localeCompare(b.p.name,'pt-BR'));
      const same=keep&&evidence&&evidence.category===category&&evidence.supplier===supplier&&evidence.month===month;
      evidence={category,supplier,month,match,keepCategory,rows,scope:[scopeText(periodText()),category?esc(lab(category)):''].filter(Boolean).join(' · '),title:category?lab(category):'Como chegamos nisso?',source:category?`<p class="records-note">Nome na fonte: ${esc(category)}</p>`:'',query:same?evidence.query:'',limit:same?evidence.limit:EVIDENCE_STEP};
      if(rows.length===1)return personEvidence(rows[0].p.id);
      C.rememberList(()=>expenseEvidence(category,supplier,month,true));
      const total=rows.reduce((n,x)=>n+x.total,0),count=rows.reduce((n,x)=>n+x.count,0);
      C.showDialog(evidence.title,`<p class="dialog-subtitle">Despesas por deputado.</p><p class="records-note">${evidence.scope}</p>${evidence.source}<div class="calculation-result">${money(total)}<small>Soma de ${number(count)} registros oficiais de ${number(rows.length)} deputados</small></div><label class="activity-search"><span class="sr-only">Buscar deputado</span><input id="evidence-search" type="search" autocomplete="off" placeholder="Buscar deputado" value="${esc(evidence.query)}"></label><div id="evidence-people"></div><p class="fixture-note">Salários, gabinete e emendas não entram nesta soma.</p>`);
      renderEvidencePeople();
    });
  }
  function renderEvidencePeople() {
    const box=$('#evidence-people');if(!box||!evidence)return;
    const q=folded(evidence.query).trim(),list=q?evidence.rows.filter(x=>folded(x.p.name).includes(q)):evidence.rows,shown=list.slice(0,evidence.limit);
    box.innerHTML=`<p class="p-small activity-count">Mostrando ${number(shown.length)} de ${number(list.length)} deputado${list.length===1?'':'s'}</p><table class="data-table evidence-people"><thead><tr><th>Deputado(a)</th><th>Registros</th><th>Valor líquido</th></tr></thead><tbody>${shown.map(x=>`<tr><td><button class="text-button" data-p-evidence-person="${x.p.id}">${esc(x.p.name)} →</button></td><td>${number(x.count)}</td><td>${money(x.total)}</td></tr>`).join('')||`<tr><td colspan="3">${q?'Nenhum deputado encontrado para essa busca.':'Nenhum registro neste recorte.'}</td></tr>`}</tbody></table>${list.length>shown.length?`<button class="outline-button activity-more" data-p="evidence-more">Mostrar mais ${Math.min(EVIDENCE_STEP,list.length-shown.length)}</button>`:''}`;
  }
  function personEvidence(id) {
    const view=evidence,p=view.rows.find(x=>x.p.id===id).p;
    C.rememberList(()=>{evidence=view;return personEvidence(id);});
    return C.withRecords([p],([list])=>{
      const items=list.filter(r=>view.match(r)&&(view.keepCategory==='Todas'||r.category===view.keepCategory)).sort(C.byRecordOrder),total=C.sum(items);
      C.showDialog(view.title,`<p class="dialog-subtitle">${esc(p.name)}, registro por registro.</p><p class="records-note">${view.scope}</p>${view.source}<div class="calculation-result">${money(total)}<small>Soma de ${items.length} registros oficiais</small></div>${view.rows.length>1?'<button class="text-button" data-p="evidence-back">← Voltar a todos os deputados</button>':''}${C.recordListHTML('Registros das despesas',items.map(r=>C.recordRow(p,r,true)),total)}<p class="fixture-note">Salários, gabinete e emendas não entram nesta soma.</p>`);
      $('#detail').classList.add('records-wide');
    });
  }
  function supplierDetail(category) {
    const rows=scopeRecords().filter(r=>r.category===category);
    const by=new Map();for(const r of rows){const t=by.get(r.supplier)||{total:0,count:0};t.total+=r.amount;t.count+=r.count;by.set(r.supplier,t);}
    const names=[...by.keys()].sort((a,b)=>by.get(b).total-by.get(a).total||a.localeCompare(b,'pt-BR'));
    C.showDialog('Da categoria ao fornecedor',`<p class="records-note">${esc(lab(category))} · ${scopeText(periodText())}</p><p class="records-note">Nome na fonte: ${esc(category)}</p><div class="calculation-result">${money(C.sum(rows))}<small>Soma dos registros da categoria selecionada</small></div><div class="supplier-list">${names.map(name=>`<button data-p-supplier="${esc(name)}" data-category="${esc(category)}"><span>${esc(name)}<small>${by.get(name).count} registros oficiais</small></span><b>${money(by.get(name).total)}</b>↗︎</button>`).join('')||'<p>Sem registros neste recorte.</p>'}</div><p class="fixture-note">Clique no fornecedor para abrir os registros. Na produção, o vínculo dependerá do identificador oficial; nomes parecidos não bastam.</p>`);
  }


  function dossier() {
    const coverage=window.ClareiaData.patrimonyVersion?'Os resultados eleitorais ficam para outra etapa. O patrimônio declarado ao TSE aparece no perfil do deputado.':'Eleições e patrimônio ainda não foram coletados e conferidos.';
    C.showDialog('Cobertura',`<p>${coverage} Emendas individuais estão disponíveis no perfil de cada deputado e na aba Emendas.</p>`);
  }

  function summary(key) {
    if(key==='expenses'||key==='records'){expenseEvidence(undefined,undefined,12);return;}
    const ppl=scopePeople();
    C.showDialog('Como chegamos nisso?',`<p class="records-note">${scopeText()} · contagem dos deputados desta versão</p><table class="data-table"><thead><tr><th>Deputado(a)</th><th>ID Câmara</th></tr></thead><tbody>${ppl.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.officialId)}</td></tr>`).join('')}</tbody><tfoot><tr><th>Total</th><td>${ppl.length}</td></tr></tfoot></table><p class="fixture-note">Não há avaliação de qualidade do mandato.</p>`);
  }
  function topCategoryOf(cells) {
    const byCat = new Map();
    for (const r of cells) byCat.set(r.category, (byCat.get(r.category) || 0) + r.amount);
    let best = null;
    for (const [cat, amount] of byCat) {
      if (!best || amount > best.amount || (amount === best.amount && lab(cat).localeCompare(lab(best.cat), 'pt-BR') < 0)) {
        best = { cat, amount };
      }
    }
    return best;
  }
  function brief() {
    const ids = [...state.favorites];
    C.showDialog('Seu resumo de acompanhamento', `<p class="records-note">Seleção local. Nenhuma notificação foi enviada.</p><div id="brief-body">${ids.length ? '<p class="records-note" role="status">Carregando…</p>' : '<p>Acompanhe uma pessoa para montar seu resumo.</p>'}</div>`);
    if (!ids.length) return;
    if (ids.every(id => savedSenators.has(id))) {
      $('#brief-body').innerHTML = ids.map(briefSenator).join('');
      return;
    }
    latestYearData().then(latest => {
      const box = $('#brief-body');
      if (box?.isConnected) box.innerHTML = briefBody(ids, latest);
    }, () => {
      const box = $('#brief-body');
      if (box?.isConnected) box.innerHTML = '<p class="records-note" role="alert">Resumo indisponível no momento. Nenhum número foi estimado.</p>';
    });
  }
  function briefSenator(id) {
    const p = savedSenators.get(id);
    return `<section class="brief-person"><h3>${esc(p.name)}</h3><a ${followedProfileAttrs(p)}>Abrir perfil</a></section>`;
  }
  function briefBody(ids, { year, index, summary, byId }) {
    const comparablePeople = summary.people.filter(q => q.comparable === true);
    const mean = comparablePeople.length ? comparablePeople.reduce((n, q) => n + q.cents, 0) / comparablePeople.length : null;
    const partial = index.scope.months.length < 12 ? `, ${ClareiaView.partialLabel(index.scope.months, year)}` : '';
    return ids.map(id => {
      if (savedSenators.has(id)) return briefSenator(id);
      const p = C.person(id), entry = p && byId.get(String(p.officialId));
      if (!p) return '';
      const hasData = Boolean(entry) && !entry.noExercise && !(entry.heldMonths?.length && !entry.records);
      const total = hasData ? entry.cents : null;
      const totalText = hasData ? money(total) : 'sem dados';
      let top = null;
      if (hasData) for (const c of entry.categories ?? []) if (!top || c.cents > top.cents || (c.cents === top.cents && lab(c.category).localeCompare(lab(top.category), 'pt-BR') < 0)) top = c;
      const topText = top ? `${esc(lab(top.category))} (${compact(top.cents)})` : 'sem dados';
      let comparisonRow = '';
      if (hasData && entry.comparable === true && mean !== null) {
        const cmp = C.compareValues(total, mean);
        const labelText = cmp.equal || (cmp.percent !== null && Math.round(cmp.percent * 10) === 0)
          ? `Na média (${compact(mean)})`
          : cmp.percent !== null
            ? `${number(cmp.percent)}% ${cmp.more ? 'acima' : 'abaixo'} da média (${compact(mean)})`
            : `${compact(cmp.diff)} ${cmp.more ? 'acima' : 'abaixo'} da média (${compact(mean)})`;
        comparisonRow = `<dt>Em relação à média</dt><dd>${labelText}</dd>`;
      }
      return `<section class="brief-person"><h3>${esc(p.name)}</h3><dl class="brief-stats"><dt>Total em ${esc(year)}${esc(partial)}</dt><dd>${totalText}</dd>${comparisonRow}<dt>Maior categoria</dt><dd>${topText}</dd></dl>${events(id).slice(0,2).map(e=>`<button data-p-event="${e.action}" data-value="${e.value}"><small>${e.date}</small><b>${e.title}</b><span>${e.text} ↗︎</span></button>`).join('')}</section>`;
    }).join('');
  }
  function assistant() {C.showDialog('Sua investigação começa aqui',`<div class="assistant-intro"><img class="assistant-spark" src="/icon.svg" alt="" width="24" height="24"><h3>Qual número você quer entender?</h3><p>Escolha uma pergunta ou escreva a sua. A busca consulta os registros oficiais desta versão, sem IA conectada.</p></div><form id="assistant-form"><label class="sr-only" for="assistant-query">Sua pergunta</label><textarea id="assistant-query" placeholder="Ex.: quem mais gastou por mês?" maxlength="300" required></textarea><button class="p-primary" type="submit">Investigar ${icon('arrow')}</button></form><div class="assistant-examples">${['Quem mais gastou por mês?','Quem mais gastou com passagens?','Quem gastou menos?'].map(q=>`<button data-p-ask="${esc(q)}">${esc(q)}${icon('arrow')}</button>`).join('')}</div><p class="p-small">Cobertura: ${C.all().length} deputados, despesas de ${C.span()}.</p>`);setTimeout(()=>$('#assistant-query')?.focus(),30);}
  C.openState=uf=>{pickState(uf);scrollToSection(narrow.matches?'atlas-state':'atlas');};
  function runAsk(q) {C.closeDialog().then(()=>{C.ask(q);if(C.state.answer)$('#answer-slot').scrollIntoView({behavior:state.motion?'smooth':'instant',block:'center'});});}
  C.portalActive=()=>state.month!==COVER||state.highlightCategory!==null||state.othersOpen||state.mapUF!==null||state.mapMetric!=='total'||state.from!==1||state.to!==COVERAGE.length;
  const syncEstado=()=>{const {titles}=window.ClareiaPages;C.setPath(state.mapUF?`/estado/${state.mapUF}`:'/',state.mapUF?titles.state(state.mapUF,UF[state.mapUF][0]):titles.home);};
  document.addEventListener('clareia:reset',()=>{state.month=COVER;state.highlightCategory=null;state.othersOpen=false;state.catsOpen=false;state.mapUF=null;state.mapOpen=false;syncEstado();state.mapMetric='total';state.from=1;state.to=COVERAGE.length;});
  document.addEventListener('clareia:change',updateAll);
  document.addEventListener('clareia:change',fillFooter);
  addEventListener('hashchange',syncNews);
  addEventListener('hashchange',scrollToHash);
  addEventListener('popstate',syncNews);
  document.addEventListener('clareia:route',syncNews);
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const link=e.target.closest('a[href]');
    if(!link)return;
    if(link.matches('#home-following a[href="#acompanhar"]') && C.state.house === 'senado') {
      e.preventDefault();
      $('[data-house="camara"]')?.click();
      if (location.hash === '#acompanhar') scrollToHash();
      else location.hash = 'acompanhar';
      return;
    }
    if(link.matches('.section-dock a[href="/rankings"],.section-dock a[href="/presenca"],.hero-shortcuts a[href="/rankings"]')){
      e.preventDefault();
      const target=link.pathname+location.search;
      if(target!==location.pathname+location.search+location.hash)history.pushState(null,'',target);
      syncNews();
      C.openRoute(C.parseRoute(link.pathname));
    }else if(link.hash&&link.hash===location.hash&&link.origin===location.origin&&link.pathname===location.pathname&&link.search===location.search){
      if(scrollToSection(link.hash.slice(1)))e.preventDefault();
    }
  });
  // Empty space in a directory card opens the profile; buttons, links and text selection keep their own behavior.
  document.addEventListener('click',e=>{
    const card=e.target.closest('.directory-card');
    if(!card||e.target.closest('button,a,input,label')||String(getSelection()))return;
    card.querySelector('[data-action=profile]')?.click();
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-p-highlight],[data-p],[data-p-follow],[data-p-uf],[data-p-category],[data-p-supplier],[data-p-evidence-person],[data-p-drill],[data-p-month],[data-p-metric],[data-p-topic],[data-p-dossier],[data-p-event],[data-p-summary],[data-p-ask],[data-p-add-compare]');if(!b)return;
    if(b.dataset.p==='toggle-section'){
      setSectionOpen(b.closest('.is-collapsible'),b.getAttribute('aria-expanded')==='false');
      return;
    }
    if(b.dataset.p==='compare-cycle'){
      cycleComparisonReading();
      if(comparisonHoverTimer!==undefined)startComparisonHover(b);
      return;
    }
    if(b.dataset.pHighlight===OTHERS){state.othersOpen=!state.othersOpen;state.highlightCategory=null;updateSpending();focusMatch(`[data-donut-slice][data-p-highlight="${OTHERS}"]`);previewDonut(null);return;}
    if(b.dataset.pHighlight){state.othersOpen=false;const slice=b.hasAttribute('data-donut-slice');state.highlightCategory=state.highlightCategory===b.dataset.pHighlight?null:b.dataset.pHighlight;updateSpending();focusMatch(`${slice?'[data-donut-slice]':'.donut-legend button'}[data-p-highlight="${CSS.escape(b.dataset.pHighlight)}"]`);previewDonut(null);return;}
    if(b.dataset.pEvidencePerson){personEvidence(b.dataset.pEvidencePerson);return;}
    if(b.dataset.pSupplier){expenseEvidence(b.dataset.category,b.dataset.pSupplier);return;}
    if(b.dataset.pDrill){supplierDetail(b.dataset.pDrill);return;}
    if(b.dataset.pAddCompare){state.a=b.dataset.pAddCompare;if(state.b===state.a)state.b=C.byTotal().find(p=>p.id!==state.a).id;renderPart('comparacao',comparison);if(editorial){C.toast(`${C.person(state.a).name.split(' ')[0]} entrou na comparação, ao lado de ${C.person(state.b).name.split(' ')[0]}.`);const h=$('#comparacao h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}}scrollToSection('comparacao',state.motion?'smooth':'instant');return;}
    if (b.dataset.pFollow) {
      const id = b.dataset.pFollow, on = !state.favorites.has(id);
      if (on) state.favorites.add(id);
      else state.favorites.delete(id);
      visitNews.delete(id);
      visitDelta.delete(id);
      save('clareia-favorites', [...state.favorites].map(id => savedSenators.get(id) ?? id));
      if (on && !savedSenators.has(id)) saveVisit();
      if (!on) forgetVisit(id);
      const section = b.closest('.p-section,#home-following');
      const notice = b.closest('.profile-head')?.querySelector('.profile-follow-notice');
      updateSaved();
      if (!b.isConnected) {
        const replacement = section?.querySelector(`[data-p-follow="${CSS.escape(id)}"],a[data-id="${CSS.escape(id)}"]`)
          ?? section?.querySelector('[data-p-follow], #home-following-title');
        replacement?.focus({preventScroll:true});
      }
      // Visit news covers deputies only, so a senator gets no promise of news.
      const message = on ? (String(id).startsWith('senador-') ? 'Salvo neste navegador.' : 'Salvo neste navegador. Na próxima visita, as novidades aparecem no topo da página inicial.') : 'Perfil removido do acompanhamento.';
      if (notice) notice.textContent = message;
      else C.toast(on ? 'Perfil salvo neste navegador.' : message);
      return;
    }
    if(b.dataset.pUf){if(!pickState(b.dataset.pUf))focusMatch(`[data-p-uf="${state.mapUF}"]`);return;}
    if(b.dataset.pCategory){expenseEvidence(b.dataset.pCategory);return;}
    if(b.dataset.pMonth){state.month=+b.dataset.pMonth;renderPart('despesas',spending);focusMatch(`[data-p-month="${state.month}"]`);return;}
    if(b.dataset.pMetric){C.state.metric=b.dataset.pMetric;C.refresh();focusMatch(`[data-p-metric="${C.state.metric}"]`);return;}
    if(b.dataset.pTopic){state.topic=b.dataset.pTopic;renderPart('projetos',projectSection);watchMotion();focusMatch(`[data-p-topic="${state.topic}"]`);return;}
    if(b.dataset.pDossier){dossier(b.dataset.pDossier);return;}
    if(b.dataset.pSummary){summary(b.dataset.pSummary);return;}
    if(b.dataset.pAsk){runAsk(b.dataset.pAsk);return;}
    if(b.dataset.pEvent){const kind=b.dataset.pEvent,id=b.dataset.value;if(kind==='records')C.recordTable(C.person(id));else C.profile(id);return;}
    switch(b.dataset.p){
            case 'more-suppliers':{const before=state.supplierLimit;state.supplierLimit+=SUPPLIER_STEP;updateSpending();focusMatch(`#despesas .supplier-list > button:nth-child(${before+1})`);break;}
            case 'more-cats':state.catsOpen=true;updateSpending();focusMatch(`.donut-legend > button:nth-child(${CATEGORY_ROWS+1})`);break;
            case 'fewer-cats':state.catsOpen=false;state.othersOpen=false;state.highlightCategory=null;updateSpending();focusMatch('.donut-tail [data-p=more-cats]');break;
            case 'fewer-suppliers':state.supplierLimit=8;updateSpending();focusMatch('#supplier-search');break;
            case 'evidence-more':{const before=evidence.limit;evidence.limit+=EVIDENCE_STEP;renderEvidencePeople();($(`#evidence-people tbody tr:nth-child(${before+1}) button`)||$('[data-p=evidence-more]'))?.focus();break;}
            case 'evidence-back':expenseEvidence(evidence.category,evidence.supplier,evidence.month,true);break;
      case 'clear-highlight':state.highlightCategory=null;state.othersOpen=false;updateSpending();focusMatch('.donut-legend button:not(:disabled)');break;
      case 'spend-evidence':expenseEvidence();break;
      case 'map-evidence':{
        const average=state.mapMetric==='average', people=C.all().filter(p=>!p.noExercise);
        const rows=Object.entries(UF).map(([uf,[name]])=>{
          const profiles=people.filter(p=>p.uf===uf);
          if(!profiles.length)return '';
          const comparable=average?profiles.filter(C.comparable):[];
          return `<tr><td>${uf} / ${name}</td>${average?`<td>${mapFormat(comparable.length?C.sum(comparable.flatMap(C.cells)):null)}</td><td>${comparable.length}</td>`:`<td>${profiles.length}</td>`}<td>${mapFormat(mapValue(uf))}</td></tr>`;
        }).join('');
        C.showDialog('Como calculamos o mapa?',`<p class="records-note">${C.span()} · ${catText(C.state.category)}</p><p>UF de representação, não destino da despesa. Média por representante = soma das despesas dividida pelo número de representantes comparáveis da UF; não ajusta tempo em exercício.</p><div class="table-scroll"><table class="data-table${average?' map-average-table':''}"><thead><tr><th>UF</th>${average?'<th>Soma</th><th>Comparáveis</th>':'<th>Perfis</th>'}<th>Valor</th></tr></thead><tbody>${rows}</tbody></table></div>${ufNoteLine(people)}<p class="fixture-note">UF de representação conforme o cadastro da Câmara. UFs sem deputados neste recorte aparecem como indisponíveis; indisponível não significa zero.</p>`);break;
      }
      case 'map-toggle':state.mapOpen=!state.mapOpen;renderPart('atlas',atlas);focusMatch('[data-p=map-toggle]');break;
      case 'map-metric':state.mapMetric=b.dataset.value;renderPart('atlas',atlas);focusMatch('[data-p=map-metric][data-value='+state.mapMetric+']');break;
      case 'activity-more':{const kind=b.dataset.kind;listState[kind].limit+=LIST_STEP;renderList(kind);focusMatch(`[data-p=activity-more][data-kind=${kind}]`);break;}
      case 'map-reset':state.mapUF=null;syncEstado();renderPart('atlas',atlas);focusMatch('[data-p=map-reset]');break;
      case 'apply-state':{const local=C.all().filter(p=>!p.noExercise&&p.uf===state.mapUF);state.a=local[0].id;state.b=(local[1]||C.byTotal().find(p=>p.id!==state.a)).id;C.state.uf=state.mapUF;C.refresh();}C.toast(`Recorte aplicado: ${UF[state.mapUF][0]}.`);break;
      case 'swap':[state.a,state.b]=[state.b,state.a];renderPart('comparacao',comparison);focusMatch('[data-p="swap"]');break;
      case 'compare-evidence':C.evidence(state.a,{kind:'gastos',compare:state.b});break;
      case 'ask-comparison':runAsk(`Compare ${C.person(state.a).name} e ${C.person(state.b).name} em ${C.state.year}${C.state.metric==='mensal'?' por mês':''}${C.state.category!=='Todas'?' com '+lab(C.state.category):''}`);break;
      case 'clear-projects':state.topic='Todos';state.stage='Todos';state.projectQuery='';renderPart('projetos',projectSection);watchMotion();break;
      case 'clear-directory':state.rosterQuery='';state.rosterUF='Todos';state.rosterParty='Todos';renderPart('pessoas',directory);$('#roster-query')?.focus();break;
      case 'timeline-expand':{const extras=[...b.parentElement.querySelectorAll('[data-extra]')];if(b.getAttribute('aria-expanded')==='true')extras.forEach(x=>{x.hidden=true;});else extras.filter(x=>x.hidden).slice(0,5).forEach(x=>{x.hidden=false;});const left=extras.filter(x=>x.hidden).length;b.setAttribute('aria-expanded',String(!left));b.textContent=left?`Mostrar mais ${Math.min(5,left)}`:'Mostrar menos';break;}
      case 'timeline-type':{const type=b.dataset.type;if(state.timelineTypes.has(type))state.timelineTypes.delete(type);else state.timelineTypes.add(type);state.timelineLimit=TIMELINE_STEP;document.querySelectorAll('[data-p=timeline-type]').forEach(x=>x.setAttribute('aria-pressed',state.timelineTypes.has(x.dataset.type)));renderTimeline();break;}
      case 'brief':brief();break;
      case 'assistant':if(editorial){$('#query').scrollIntoView({block:'center',behavior:state.motion?'smooth':'instant'});$('#query').focus({preventScroll:true});}else assistant();break;
      case 'top':window.scrollTo({top:0,behavior:state.motion?'smooth':'instant'});break;
      case 'coverage':C.showDialog('Cobertura desta versão',`<div class="text-content"><h3>O que esta versão cobre.</h3><p>${C.all().length} deputados, ${C.span()}, despesas da cota parlamentar com dados oficiais da Câmara. Emendas individuais com ligação revisada de autoria (Portal da Transparência/CGU) ficam no perfil do deputado e na aba Emendas.</p><p>${window.ClareiaData.billsApproved||window.ClareiaData.votesApproved?`${[window.ClareiaData.billsApproved?'':'Projetos',window.ClareiaData.votesApproved?'':'Votações',window.ClareiaData.patrimonyVersion?'Resultados eleitorais':'Eleições e patrimônio'].filter(Boolean).join(', ')} ainda não foram coletados nesta versão.`:window.ClareiaData.patrimonyVersion?'Projetos, votações nominais e resultados eleitorais ainda não foram coletados.':'Projetos, votações, eleições e patrimônio ainda não foram coletados.'}</p>${window.ClareiaData.patrimonyVersion?'<p>Patrimônio declarado nas candidaturas, com dados oficiais do TSE, fica no perfil do deputado.</p>':''}<p>A busca usa regras locais, sem IA conectada. Favoritos ficam só neste navegador.</p></div>`);break;
      case 'reset-saved':state.favorites.clear();visitNews.clear();visitDelta.clear();storedVisit=null;save('clareia-favorites',[]);try{localStorage.removeItem(VISIT_KEY);}catch{}updateSaved();C.toast('Favoritos locais apagados.');break;
    }
  });
  document.addEventListener('click',e=>{
    const m=e.target.closest('[data-action=map-more],[data-action=map-less]');
    if(m){const before=state.mapLimit,more=m.dataset.action==='map-more';state.mapLimit=more?before+MAP_STEP:MAP_STEP;renderPart('atlas',atlas);(more?document.querySelectorAll('.atlas-people > div')[before]?.querySelector('button'):$('[data-action=map-more]'))?.focus({preventScroll:more});return;}
    const b=e.target.closest('[data-action=roster-more],[data-action=roster-less]');if(!b)return;
    const before=state.rosterLimit,more=b.dataset.action==='roster-more';state.rosterLimit=more?before+ROSTER_STEP:ROSTER_STEP;
    renderPart('directory-grid',directoryCards);
    (more?document.querySelectorAll('#directory-grid .directory-card')[before]?.querySelector('button'):$('[data-action=roster-more]'))?.focus({preventScroll:more});
  });
  // Search the same people as the native picker without mounting its options.
  function filterPeople(input){
    const select=$('#'+input.dataset.filter),list=$('#'+input.dataset.filter+'-options');if(!select||!list)return;
    const q=folded(input.value).trim(),mode=select.dataset.personOptions;
    const found=q?sortedPeople().filter(p=>folded(personOptionLabel(p,mode)).includes(q)):[];
    list.innerHTML=found.slice(0,50).map((o,i)=>`<li id="${list.id}-${i}" role="option" data-value="${esc(o.id)}" aria-selected="false">${esc(personOptionLabel(o,mode))}</li>`).join('')||(q?'<li class="person-none" aria-disabled="true">Nenhum deputado encontrado</li>':'');
    list.hidden=!q;input.setAttribute('aria-expanded',String(!!q));input.removeAttribute('aria-activedescendant');
  }
  function pickPerson(input,value){
    const select=$('#'+input.dataset.filter);if(!select||!value)return;
    const list=$('#'+input.dataset.filter+'-options');if(list)list.hidden=true;input.setAttribute('aria-expanded','false');
    if(select.value!==value){setPersonSelection(select,value);select.dispatchEvent(new Event('change',{bubbles:true}));}
  }
  document.addEventListener('keydown',e=>{
    const input=e.target.closest?.('.person-filter');if(!input)return;
    const list=$('#'+input.dataset.filter+'-options'),items=list?[...list.querySelectorAll('[role=option]')]:[];
    if(e.key==='Escape'){if(list&&!list.hidden){list.hidden=true;input.setAttribute('aria-expanded','false');e.preventDefault();}return;}
    if(!items.length)return;
    const at=items.findIndex(li=>li.getAttribute('aria-selected')==='true');
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const next=e.key==='ArrowDown'?Math.min(items.length-1,at+1):Math.max(0,at-1);items.forEach((li,i)=>li.setAttribute('aria-selected',String(i===next)));input.setAttribute('aria-activedescendant',items[next].id);items[next].scrollIntoView({block:'nearest'});}
    if(e.key==='Enter'){e.preventDefault();pickPerson(input,(items[at]||items[0]).dataset.value);}
  });
  // mousedown keeps the focus in the box until the choice is made.
  document.addEventListener('mousedown',e=>{const li=e.target.closest?.('.person-options [role=option]');if(!li)return;e.preventDefault();pickPerson($('#'+li.closest('.person-options').id.replace(/-options$/,'')+'-filter'),li.dataset.value);});
  document.addEventListener('focusout',e=>{const input=e.target.closest?.('.person-filter');if(!input)return;setTimeout(()=>{const list=$('#'+input.dataset.filter+'-options');if(list&&document.activeElement!==input){list.hidden=true;input.setAttribute('aria-expanded','false');}},120);});
  document.addEventListener('pointerover',e=>{
    const toggle=e.target.closest?.('.compare-reading-toggle');
    if(e.pointerType==='mouse'&&toggle&&!toggle.contains(e.relatedTarget))startComparisonHover(toggle);
  });
  document.addEventListener('pointerout',e=>{
    const toggle=e.target.closest?.('.compare-reading-toggle');
    if(e.pointerType==='mouse'&&toggle&&!toggle.contains(e.relatedTarget))stopComparisonHover();
  });
  document.addEventListener('input',e=>{
    if(e.target.classList.contains('person-filter')){filterPeople(e.target);return;}
    if(e.target.id==='supplier-search'){state.supplierQuery=e.target.value;state.supplierLimit=8;updateSpending();return;}
    if(e.target.id==='evidence-search'&&evidence){evidence.query=e.target.value;evidence.limit=EVIDENCE_STEP;renderEvidencePeople();return;}
    const search=/^activity-search-(bills|votes)$/.exec(e.target.id||'');if(search){listState[search[1]].query=e.target.value;listState[search[1]].limit=LIST_STEP;renderList(search[1]);return;}
    if(e.target.id==='linked-from'||e.target.id==='linked-to'){const isFrom=e.target.id==='linked-from';state[isFrom?'from':'to']=+e.target.value;if(state.from>state.to)state[isFrom?'to':'from']=+e.target.value;$('#linked-from').value=state.from;$('#linked-to').value=state.to;$('#linked-from-label').textContent=months[COVERAGE[state.from-1]];$('#linked-to-label').textContent=months[COVERAGE[state.to-1]];$('#linked-result').innerHTML=linkedChart();fitChartHits();}
    if(e.target.id==='spend-range'){state.month=+e.target.value;updateSpending();}
    if(e.target.id==='roster-query'){state.rosterQuery=e.target.value;state.rosterLimit=ROSTER_STEP;renderPart('directory-grid',directoryCards);}
  });
  document.addEventListener('change',e=>{
    const id=e.target.id,val=e.target.value;
    
    if(id==='map-select'){const browsing=selectKeys;selectKeys=false;if(!pickState(val||null,browsing))focusMatch('#map-select');}
    if(id==='activity-bills'||id==='activity-votes'){state.activity=val;activityShown=null;for(const list of Object.values(listState)){list.limit=LIST_STEP;list.query='';}document.querySelectorAll('#activity-bills,#activity-votes').forEach(select=>setPersonSelection(select,val));document.querySelectorAll('#bills-list,#votes-list').forEach(el=>el.setAttribute('aria-busy','true'));hydrateActivity();return;}
    if(id==='compare-a'||id==='compare-b'){const k=id==='compare-a'?'a':'b',other=k==='a'?'b':'a';if(state[other]===val)state[other]=state[k];state[k]=val;renderPart('comparacao',comparison);focusMatch('#'+id);if(editorial&&id==='compare-a'){state.voter=val;state.timeline=val;state.timelineLimit=TIMELINE_STEP;renderPart('votacoes',voteSection);renderPart('acompanhar',following);watchMotion();focusMatch('#compare-a');}}
    if(id==='patrimony-person'){state.patrimonyDeputy=val;renderPatrimonyResult();return;}
    if(id==='timeline-person'){state.timeline=val;state.timelineLimit=TIMELINE_STEP;renderPart('acompanhar',following);watchMotion();focusMatch('#timeline-person');hydrateTimeline();}
    if(id==='roster-uf'||id==='roster-party'){state[id==='roster-uf'?'rosterUF':'rosterParty']=val;renderPart('directory-grid',directoryCards);}
  });
  document.addEventListener('submit',e=>{if(e.target.id==='assistant-form'){e.preventDefault();const q=$('#assistant-query').value.trim();if(q)runAsk(q);}});
  // A closed select changes on every arrow or letter key: moving focus then would stop the reader mid-list.
  document.addEventListener('keydown',e=>{if(e.target.id==='map-select')selectKeys=!e.altKey&&!['Enter',' ','Tab','Escape'].includes(e.key);});
  document.addEventListener('pointerdown',e=>{if(e.target.id==='map-select')selectKeys=false;});
  narrow.addEventListener('change',()=>{const inside=$('#atlas')?.contains(document.activeElement);renderPart('atlas',atlas);if(inside)focusMatch(state.mapUF?'#atlas .atlas-title':'#map-select');});
  document.addEventListener('keydown',e=>{if(e.target.matches('.donut-legend [data-p-highlight]')&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const rows=[...document.querySelectorAll('.donut-legend [data-p-highlight]:not(:disabled)')],next=rows[rows.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)];next?.click();return;}if(e.target.matches('[data-p-uf]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&!$('#detail').open&&C.state.house!=='senado'){e.preventDefault();$('#query').focus();$('#query').scrollIntoView({block:'center',behavior:state.motion?'smooth':'instant'});}});
  let ticking=false;
  addEventListener('scroll',()=>{if(!ticking){requestAnimationFrame(()=>{const max=document.documentElement.scrollHeight-innerHeight;const bar=$('.page-progress i');if(bar)bar.style.width=`${max?scrollY/max*100:0}%`;spySections();document.body.classList.toggle('past-hero',scrollY>innerHeight*.9);ticking=false;});ticking=true;}},{passive:true});
  addEventListener('resize',syncDockFade,{passive:true});
  document.addEventListener('pointermove',e=>{if(C.model!=='explorador'||!state.motion||e.pointerType==='touch')return;const card=e.target.closest('.dossier-card,.project-card');if(!card)return;const r=card.getBoundingClientRect();card.style.setProperty('--tilt-x',`${-(e.clientY-r.top-r.height/2)/r.height*3}deg`);card.style.setProperty('--tilt-y',`${(e.clientX-r.left-r.width/2)/r.width*3}deg`);});
  document.addEventListener('pointerout',e=>{const card=e.target.closest('.dossier-card,.project-card');if(card&&!card.contains(e.relatedTarget)){card.style.setProperty('--tilt-x','0deg');card.style.setProperty('--tilt-y','0deg');}});
  reduced.addEventListener('change',e=>{if(e.matches){state.motion=false;document.body.dataset.motion='off';watchMotion();}});
  // Run after the existing action handlers so outside controls still complete their action.
  document.addEventListener('click', e => {
    if (!state.highlightCategory && !state.othersOpen) return;
    // The click may already have replaced its own target (dialog body, supplier list), so test the path fixed at dispatch time.
    if (e.composedPath().some(node => node instanceof Element && node.matches('.interactive-donut,.donut-legend,.donut-caption,.p-mini-bars,.category-focus,.supplier-list,#detail,.supplier-more,.supplier-search,[data-p=spend-evidence],#spend-range'))) return;
    state.highlightCategory = null;
    state.othersOpen = false;
    updateSpending();
    previewDonut(null);
  });
  const donutTarget = target => target instanceof Element ? target.closest('[data-donut-slice],.donut-legend [data-p-highlight]:not(:disabled)') : null;
  document.addEventListener('pointerover', e => {
    const target = donutTarget(e.target);
    if (target && e.pointerType !== 'touch') previewDonut(target.dataset.pHighlight);
  });
  document.addEventListener('pointerout', e => {
    if (donutTarget(e.target) && e.pointerType !== 'touch') previewDonut(donutTarget(e.relatedTarget)?.dataset.pHighlight);
  });
  document.addEventListener('focusin', e => {
    const target = donutTarget(e.target);
    if (target) previewDonut(target.dataset.pHighlight);
  });
  document.addEventListener('focusout', e => {
    if (donutTarget(e.target)) previewDonut(donutTarget(e.relatedTarget)?.dataset.pHighlight);
  });
  document.addEventListener('keydown', e => {
    if (e.target.matches('[data-donut-slice]') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });
  const route=C.parseRoute(location.pathname);
  if(route?.type==='page'){C.renderPage(route.name);fillFooter();return;}
  const opensBeforePortal = ['deputado','senador','votacoes'].includes(route?.type);
  if(route?.type==='partido'&&!$('#detail').open)C.openRoute(route,{initial:true});
  if(route?.type==='estado'&&UF[route.uf]){state.mapUF=route.uf;stateTitle='h1';}
  function syncHouse() {
    const senado=C.state.house==='senado';
    syncNews();
    const portal=$('.full-portal');if(portal)portal.hidden=senado;
    const dock=$('.section-dock');if(dock)dock.hidden=senado;
    const pending=$('.supplier-pending');if(pending)pending.hidden=senado;
    const launcher=$('.assistant-launcher');if(launcher)launcher.hidden=senado;
    for(const id of ['atlas','projetos','votacoes','presenca']){const el=$('#'+id);if(el)el.hidden=senado;}
    const keyVote=$('#votacao-chave'), hideKeyVote=senado||!syncKeyVote;
    if(keyVote && keyVote.hidden!==hideKeyVote){keyVote.hidden=hideKeyVote;syncKeyVote?.();}
  }
  if(C.state.house==='senado'){if($('.footer'))fillFooter();syncHouse();}
  // Every section reads the monthly and supplier cells, so the page is drawn only once they are loaded.
  function mountPortal() {
    // What a direct visit waits for is fetched beside the supplier file, not after the sections are drawn.
    if(location.hash||['section','estado'].includes(C.parseRoute(location.pathname)?.type)){
      const data=window.ClareiaData;
      if(data.attendanceVersion)C.attendanceRanking();
      if(data.votesApproved)C.loadVotesIndex().catch(()=>{});
      if(data.billsApproved||data.votesApproved)activityData(C.person(activityPerson()).officialId).catch(()=>{});
    }
    D.loadSuppliers().then(async ()=>{
      await mount();
      C.filterDirectory();
      updateFollowCount();
      syncHouse();
      const currentRoute=C.parseRoute(location.pathname);
      // Two frames: the settled lists have to be painted once before the jump, or the browser counts the jump as a layout shift.
      const afterLayout=fn=>(document.fonts?.ready??Promise.resolve()).then(()=>{const here=location.href;whenSettled($('#main'),()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{if(location.href===here)fn();})));});
      // A collapsed target opens before the wait, so opening it and jumping to it are never in the same frame.
      const landing=currentRoute?.type==='section'?currentRoute.id:currentRoute?.type==='estado'&&UF[currentRoute.uf]?'atlas':location.hash.slice(1);
      const section=landing&&document.getElementById(landing)?.closest('#rankings,.p-section');
      if(section)setSectionOpen(section,true);
      if(currentRoute?.type!=='section'&&location.hash)afterLayout(()=>landOnSection(location.hash.slice(1)));
      if(currentRoute?.type==='estado'&&UF[currentRoute.uf]){syncEstado();afterLayout(()=>landOnSection(narrow.matches?'atlas-state':'atlas'));}
      else if(currentRoute?.type==='section')afterLayout(()=>C.openRoute(currentRoute,{initial:true}));
      else if(currentRoute&&!['deputado','senador','votacoes','partido'].includes(currentRoute.type))C.openRoute(currentRoute,{initial:true});
      const pending=C.pendingView;C.pendingView=null;
      if(pending)afterLayout(pending);
    },()=>{});
  }
  if (opensBeforePortal) {
    const target = location.pathname + location.search;
    requestAnimationFrame(() => setTimeout(() => {
      if (location.pathname + location.search === target) C.openRoute(route, { initial: true });
      const dialog = $('#detail');
      // A direct link only needs the home sections once the modal closes.
      const mountAfterRoute = () => { C.mountHome(); mountPortal(); };
      if (dialog.open) dialog.addEventListener('close', mountAfterRoute, { once: true });
      else mountAfterRoute();
    }, 0));
  } else mountPortal();
})();
