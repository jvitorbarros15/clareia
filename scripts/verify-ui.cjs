const assert = require('node:assert/strict');
const path = require('node:path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/playwright'))); }

const argv = process.argv.slice(2), everyone = argv.includes('--all'), seedAt = argv.indexOf('--seed'), onlyAt = argv.indexOf('--only');
const seed = seedAt < 0 ? 20261110 : Number(argv[seedAt + 1]), only = onlyAt < 0 ? '' : argv[onlyAt + 1].toLowerCase();
const base = process.env.BASE_URL || 'http://127.0.0.1:4174';
const checks = [];
const check = (name, fn) => checks.push({ name, fn });
// The published data may lack the case a check needs (e.g. no negative category after the housing sign fix): skip, don't fail.
class NoCase extends Error {}
const needCase = (ok, message) => { if (!ok) throw new NoCase(message); };
const text = async locator => (await locator.innerText()).replace(/\s+/g, ' ').trim();
const clean = value => value.replace(/\s+/g, ' ').trim();
const random = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

let browser;
async function at(width, { height = 900, reducedMotion = 'no-preference', search = '', init, before } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion });
  page.errors = [];
  page.on('pageerror', error => page.errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    if (message.location().url === new URL('/news.json', base).href && /\b404\b/.test(message.text())) return;
    page.errors.push(message.text());
  });
  if (init) await page.addInitScript(init);
  if (before) await before(page);
  await page.goto(search ? `${base}/${search}` : base);
  await page.waitForSelector(/^(?:(?:deputado|senador)\/|votacoes(?:\?|$))/.test(search) ? '#detail[open]' : '.full-portal');
  return page;
}

async function openMobileSections(page, ...ids) {
  if (page.viewportSize().width > 560) return;
  for (const id of ids) await page.locator(`#${id} > .p-section-toggle[aria-expanded=false]`).click();
}

// Playwright's selectOption skips native picker activation.
async function selectPerson(page, id, value) {
  const select = page.locator('#' + id);
  await select.evaluate(el => el.focus({ preventScroll: true }));
  await select.selectOption(value);
}

// Records are fetched when a list opens: wait until the loading note has been replaced.
const recordsShown = page => page.waitForFunction(() => document.querySelector('#detail').open && !document.querySelector('#detail .records-loading'));
// A Panorama list with several deputies opens on the per-deputy table; this opens its first deputy.
async function firstEvidencePerson(page) {
  await page.waitForSelector('#detail[open] .record-row, #detail[open] [data-p-evidence-person]');
  if (await page.locator('#detail [data-p-evidence-person]').count()) await page.locator('#detail [data-p-evidence-person]').first().click();
  await page.waitForSelector('#detail[open] .record-row');
}
// The ranking shows ten bars at a time: press "Mostrar mais" until the deputy's row is there.
async function revealBar(page, personId) {
  const row = page.locator(`.bar-row[data-id="${personId}"]`), more = page.locator('#comparison [data-action=bars-more]');
  while (!await row.count() && await more.count()) await more.click();
  assert.equal(await row.count(), 1, `deputy ${personId} is in the ranking`);
}
// The directory also grows in steps; its name filter finds one card.
async function revealCard(page, personId) {
  const data = await published(), name = data.index.people.find(p => p.id === personId).name;
  await page.locator('#roster-query').fill(name);
  const card = page.locator('#pessoas .directory-card', { has: page.locator(`[data-id="${personId}"]`) }).first();
  await card.waitFor();
  return card;
}
async function openRecords(page, personId) {
  await revealBar(page, personId);
  await page.locator(`.bar-row[data-id="${personId}"]`).click();
  await page.waitForSelector('#detail[open]');
  await page.locator('#detail [data-action=records]').click();
  await recordsShown(page);
}

check('opening a deputy profile at 1440 shows the header within the performance budget', async () => {
  const page = await at(1440);
  const trigger = page.locator('.directory-actions [data-action=profile]').first();
  await trigger.evaluate(button => {
    button.addEventListener('click', () => {
      const start = performance.now();
      let longest = 0;
      const collect = entries => {
        for (const entry of entries) {
          if (entry.startTime + entry.duration >= start) longest = Math.max(longest, entry.duration);
        }
      };
      const observer = new PerformanceObserver(list => collect(list.getEntries()));
      observer.observe({ type: 'longtask', buffered: true });
      const frame = () => {
        const header = document.querySelector('#detail[open] .profile-head :is(h1,h3)');
        if (!header?.getClientRects().length || getComputedStyle(header).visibility !== 'visible') {
          requestAnimationFrame(frame);
          return;
        }
        const headerMs = performance.now() - start;
        // Include the first wave of secondary rendering.
        setTimeout(() => {
          collect(observer.takeRecords());
          observer.disconnect();
          window.profileTiming = { headerMs, longest };
        }, 600);
      };
      requestAnimationFrame(frame);
    }, { capture: true, once: true });
  });
  await trigger.click();
  const timing = await (await page.waitForFunction(() => window.profileTiming, null, { timeout: 5000 })).jsonValue();
  assert.ok(timing.headerMs < 1000, `profile header took ${Math.round(timing.headerMs)} ms`);
  assert.ok(timing.longest <= 400, `longest task took ${Math.round(timing.longest)} ms`);
});

// Expected values come from the published files, read once here in integer cents, independently of the page code.
let loaded;
function published() {
  return loaded ||= (async () => {
    const get = async url => { const res = await fetch(base + url); return res.ok ? res.json() : null; };
    const manifest = await get('/manifest.json'), index = await get(`/${manifest.base}/index.json`), summary = await get(`/${manifest.base}/summary.json`);
    const withoutData = new Set(index.withoutData || []), ids = index.scope.ids.filter(id => !withoutData.has(id)), people = [];
    for (let i = 0; i < ids.length; i += 16) {
      people.push(...await Promise.all(ids.slice(i, i + 16).map(async id => {
        const meta = index.people.find(p => p.id === id);
        return { id, name: meta.name, uf: meta.uf, records: await get(`/${manifest.base}/deputados/${id}/despesas.json`) };
      })));
    }
    for (const p of people) assert.ok(Array.isArray(p.records), `published records for ${p.name}`);
    const categories = {};
    for (const p of people) for (const r of p.records) categories[r.category] = (categories[r.category] || 0) + r.cents;
    return {
      manifest, index, summary, people, categories, withoutData: [...withoutData], byId: new Map(people.map(p => [p.id, p])),
      total: people.reduce((n, p) => n + p.records.reduce((m, r) => m + r.cents, 0), 0), months: index.scope.months, domains: Object.keys(manifest.domains), year: index.scope.year,
    };
  })();
}

// The spending ranking in the order the page lists it (the comparable deputies), read once.
let ranked;
async function rankedIds(page) {
  if (ranked) return ranked;
  const probe = page || await at(1440);
  ranked = await probe.evaluate(() => window.Clareia.ranking('gastos', true).map(p => p.officialId));
  if (!page) await probe.close();
  assert.ok(ranked.length >= 3, 'the ranking has deputies');
  return ranked;
}
// Deterministic sample: the leader, the last one, and seeded-random deputies from the rest (everybody with --all).
async function sampleIds(page, n) {
  const order = await rankedIds(page);
  if (everyone || order.length <= n) return order;
  const next = random(seed), pool = order.slice(1, -1);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return [order[0], ...pool.slice(0, n - 2), order.at(-1)];
}
const reviewOutside = m => m.exerciseReview && m.exercise === 'outside' && m.records === 0;
const exercisedMonths = q => q.months.filter(m => m.exercise !== 'outside' || m.records > 0 || m.exerciseReview).length;
// Somebody the Câmara confirmed in office in the period, or with published expenses, as the summary declares.
const inOffice = q => q.records > 0 || q.months.some(m => !['unknown', 'outside', 'conflict'].includes(m.exercise));
// A name word that no other deputy shares, so a question names exactly one person.
async function uniqueWord(name) {
  const data = await published(), count = new Map();
  for (const p of data.index.people) for (const t of new Set(p.name.toLowerCase().split(' '))) count.set(t, (count.get(t) || 0) + 1);
  return name.split(' ').find(t => t.length > 3 && count.get(t.toLowerCase()) === 1);
}

const NBSP = ' ';
const brl = cents => `${cents < 0 ? '−' : ''}R$${NBSP}${(Math.abs(cents) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const brlCompact = cents => Math.abs(cents) >= 99995000
  ? `${cents < 0 ? '−' : ''}R$${NBSP}${(Math.round(Math.abs(cents) / 1000000) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${Math.round(Math.abs(cents) / 1000000) / 100 < 2 ? 'milhão' : 'milhões'}`
  : Math.abs(cents) >= 100000
  ? `${cents < 0 ? '−' : ''}R$${NBSP}${(Math.abs(cents) / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  : brl(cents);
const shortValue = cents => {
  const sign = cents < 0 ? '−' : '', abs = Math.abs(cents), br = (v, d) => v.toLocaleString('pt-BR', { maximumFractionDigits: d });
  if (abs >= 99950000) return `${sign}${br(Math.round(abs / 10000000) / 10, 1)}mi`;
  if (abs >= 9995000) return `${sign}${br(Math.round(abs / 100000), 0)}mil`;
  if (abs >= 99950) return `${sign}${br(Math.round(abs / 10000) / 10, 1)}mil`;
  return `${sign}${br(Math.round(abs / 100), 0)}R$`;
};
// Map tiles drop the currency and shorten "milhão/milhões" to "mi".
const tileText = cents => clean(brlCompact(cents)).replace('R$ ', '').replace(/ milh(?:ão|ões)$/, ' mi');
const percentOf = value => (clean(value).match(/(\d+(?:,\d+)?)%/) || [])[1];

check('no JS errors on load at 1440 and 390', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width);
    await page.waitForTimeout(300);
    assert.deepEqual(page.errors, [], `errors at ${width}`);
    await page.close();
  }
});

check('Em pauta carousel appears after the home following band and fits the page at 390 and 1440', async () => {
  const topics = {
    votacao: ['/votacoes', 'Ver votações'],
    projeto: ['#projetos', 'Ver projetos'],
    'gastos-emendas': ['#despesas', 'Ver gastos'],
    agenda: null,
    parlamentares: null,
  };
  for (const width of [390, 1440]) {
    const cardTopics = width === 390 ? Object.keys(topics).slice(0, 4) : Object.keys(topics).slice(1);
    const generatedAt = new Date().toISOString();
    const items = cardTopics.map(topic => ({
      topic, title: `Notícia de ${topic}`, url: `https://example.com/${topic}`,
      publishedAt: generatedAt, outlets: ['Veículo A', 'Veículo B'],
    }));
    let releaseFeed;
    const pendingFeed = new Promise(resolve => { releaseFeed = resolve; });
    const page = await at(width, {
      reducedMotion: 'reduce',
      before: page => page.route('**/news.json', async route => {
        await pendingFeed;
        await route.fulfill({json: {generatedAt, items}});
      }),
    });
    try {
      const carousel = page.locator('#em-pauta');
      const dockLink = page.locator('.section-dock a[href="#em-pauta"]');
      assert.equal(await carousel.count(), 0, 'no carousel while the feed is pending');
      assert.equal(await dockLink.count(), 0, 'no dock link while the feed is pending');
      assert.ok(await page.locator('.editorial-hero + #home-following').count(), 'band follows the hero without a feed');
      releaseFeed();
      await carousel.waitFor({state: 'visible'});
      assert.equal(await carousel.evaluate(section => section.nextElementSibling?.id), 'votacoes');
      assert.equal(await carousel.locator('.p-section-toggle').count(), 0);
      assert.equal(await text(dockLink), 'Em pauta');
      assert.equal(await dockLink.evaluate(link => link.nextElementSibling?.getAttribute('href')), '#votacoes');
      await dockLink.click();
      await page.waitForFunction(() => {
        const {top} = document.querySelector('#em-pauta').getBoundingClientRect();
        return location.hash === '#em-pauta' && top >= document.querySelector('.section-dock').getBoundingClientRect().bottom - 1 && top < 180;
      });

      const measurement = await carousel.evaluate(section => ({
        pageFits: document.documentElement.scrollWidth <= innerWidth,
        controls: [...section.querySelectorAll('button')].map(button => button.getBoundingClientRect())
          .filter(rect => rect.width || rect.height).map(rect => [rect.width, rect.height]),
        cards: [...section.querySelectorAll('.news-card')].map(card => {
          const block = card.querySelector('.news-card-block'), link = card.querySelector('.news-secondary');
          const {width, height, top} = block.getBoundingClientRect();
          return {
            topic: card.dataset.topic, height, width, cardWidth: card.clientWidth,
            background: getComputedStyle(block).backgroundColor,
            icon: block.querySelector('svg')?.getAttribute('stroke'),
            progressAtTop: block.querySelector('.news-progress').getBoundingClientRect().top === top,
            link: link && [link.getAttribute('href'), link.textContent.trim()],
          };
        }),
      }));
      assert.deepEqual(measurement.cards.map(card => card.topic), cardTopics);
      assert.equal(new Set(measurement.cards.map(card => card.background)).size, cardTopics.length);
      for (const card of measurement.cards) {
        assert.equal(card.height, width <= 560 ? 96 : 112);
        assert.ok(Math.abs(card.width - card.cardWidth) < 1, 'topic block fills the card width');
        assert.equal(card.icon, 'currentColor');
        assert.ok(card.progressAtTop);
        assert.deepEqual(card.link, topics[card.topic]);
      }
      assert.ok(measurement.pageFits, `horizontal page overflow at ${width}`);
      const expected = width <= 900 ? measurement.cards.length + 2 : 4;
      assert.equal(measurement.controls.length, expected, `visible control count at ${width}`);
      assert.ok(measurement.controls.every(([w, h]) => w >= 44 && h >= 44), `control target below 44px at ${width}`);
      await page.evaluate(() => { location.hash = '#acompanhar'; });
      await carousel.waitFor({state: 'hidden'});
      await dockLink.waitFor({state: 'hidden'});
    } finally {
      releaseFeed();
      await page.close();
    }
  }
});

for (const reducedMotion of ['no-preference', 'reduce']) {
  // The owner chose to keep the count-up (2026-11-07): it must end on the published value, and assistive tech always gets the final value.
  check(`panorama count-up ends on the published values (${reducedMotion === 'reduce' ? 'reduced motion' : 'motion on'})`, async () => {
    const page = await at(1440, { reducedMotion });
    const data = await published(page);
    const expected = await page.evaluate(cents => window.Clareia.compact(cents), data.total);
    const button = page.locator('[data-p-summary=expenses]');
    assert.match(clean(await button.getAttribute('aria-label')), new RegExp('^' + clean(expected).replace(/[.$]/g, '\\$&')), 'aria-label carries the final value from the start');
    await page.evaluate(() => document.querySelector('#panorama').scrollIntoView());
    if (reducedMotion === 'reduce') assert.equal(await text(button.locator('strong')), clean(expected), 'no count-up under reduced motion');
    // Counting 500+ deputies can take longer than the pilot's three: it only has to end on the published value.
    await page.waitForFunction(([selector, value]) => document.querySelector(selector).textContent.replace(/\s+/g, ' ').trim() === value, ['[data-p-summary=expenses] strong', clean(expected)], { timeout: 8000 }).catch(() => {});
    assert.equal(await text(button.locator('strong')), clean(expected), 'count-up ends on the published value');
    await page.close();
  });
}

check('no broken accents', async () => {
  const page = await at(1440);
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal((body.match(/[a-zà-ú]\?[a-zà-ú]/gi) || []).join(', '), '', 'literal ? inside words');
  const details = await page.evaluate(() => [...document.querySelectorAll('[data-detail]')].map(el => el.dataset.detail).filter(d => d.includes('?')));
  assert.deepEqual(details, [], 'literal ? in hover details');
  await page.close();
});

check('one percentage per category', async () => {
  const page = await at(1440);
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  await page.locator('.donut-legend [data-p-highlight]:not(:disabled)').first().click();
  await page.mouse.move(0, 0);
  const readout = await text(page.locator('.donut-readout'));
  const focus = await text(page.locator('.category-focus'));
  assert.ok(percentOf(readout), `percentage in the donut readout: ${readout}`);
  assert.equal(percentOf(readout), percentOf(focus), `readout "${readout}" vs focus "${focus}"`);
  assert.match(readout, /das despesas positivas/);
  assert.match(focus, /das despesas positivas/);
  await page.close();
});

check('adjustments explained', async () => {
  const page = await at(1440);
  const data = await published(page);
  const negative = Object.values(data.categories).filter(c => c < 0).reduce((n, c) => n + c, 0);
  needCase(negative < 0, 'the published sample has a negative category');
  const body = clean(await page.evaluate(() => document.body.innerText));
  assert.ok(body.includes(clean(`Ajustes negativos de ${brl(negative)} não entram nas fatias`)), `adjustment line for ${brl(negative)}`);
  await page.close();
});

check('scope labels follow the coverage', async () => {
  const page = await at(1440);
  const data = await published(page);
  const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const span = `${names[data.months[0] - 1]}–${names[data.months.at(-1) - 1]} ${data.summary.scope.year}`;
  assert.equal(await page.evaluate(() => window.Clareia.span()), span, 'the span follows the published months');
  // The deputies with exercise in the period are the ones the Panorama counts.
  const counted = data.summary.people.filter(inOffice).length;
  let body = clean(await page.evaluate(() => document.body.innerText));
  // A deputy may be called "Brasil" (e.g. "Marco Brasil · PR"), so published names are taken out before looking for the banned label.
  for (const name of data.index.people.map(p => p.name).filter(n => /Brasil/.test(n))) body = body.split(name).join('');
  for (const banned of ['Brasil ·', 'totais anuais', `· ${data.year} ·`, 'jan–Fev']) assert.ok(!body.includes(banned), `body has "${banned}"`);
  assert.ok(body.includes(span), `body has ${span}`);
  assert.match(body, new RegExp(String.raw`Panorama de \d+ ${counted}\s?deputados · ${span}`), `Panorama counts ${counted} deputados · ${span}: ${body.match(/Panorama de \d+.{0,80}/)}`);
  await page.close();
});

check('Panorama header separates the number of deputies from the word', async () => {
  const page = await at(1440);
  assert.doesNotMatch(clean(await page.locator('.p-overview-head span:not(.year-collecting)').innerText()), /^\d+deputados?/, 'the count runs into the word');
  const manifest = await (await page.request.get(base + '/manifest.json')).json();
  const notice = page.locator('.p-overview-head .year-collecting');
  if ((manifest.years ?? []).some(y => [2023, 2024].includes(Number(y.year)))) {
    assert.equal(await notice.count(), 0, 'the Panorama notice is hidden once either year is published');
  } else {
    assert.equal(await text(notice), 'Despesas de 2023 e 2024 em coleta e conferência; entram nas próximas semanas.');
  }
  await page.close();
});

check('copy', async () => {
  const page = await at(1440);
  const data = await published(page);
  const body = clean(await page.evaluate(() => document.body.innerText));
  if (data.summary.votesId) assert.ok(body.includes(`Votações nominais de ${data.summary.votesYears.join(', ')}.`), 'votações copy for collected votes');
  else assert.ok(body.includes('Votações nominais ainda não foram coletadas'), 'votações copy');
  const negative = Object.values(data.categories).find(c => c < 0);
  needCase(negative < 0, 'the published sample has a negative category');
  await page.locator('#despesas [data-p=more-cats]').click();
  const listed = clean(await page.locator('#despesas .donut-legend').innerText());
  assert.ok(listed.includes(clean(brlCompact(negative))), `negative compact value ${brlCompact(negative)} in the category list`);
  await page.locator('#despesas .donut-caption [data-p=spend-evidence]').click();
  await page.waitForSelector('#detail[open]');
  assert.doesNotMatch(await page.locator('#detail-body').innerText(), /fict[íi]ci/i, 'no fictional wording in the evidence dialog');
  await page.close();
});

const settle = page => page.waitForTimeout(500);
const peopleOf = page => sampleIds(page, 4);

const jpegBox = bytes => { for (let i = 2; i + 9 < bytes.length; i += 2 + bytes.readUInt16BE(i + 2)) { if (bytes[i] !== 0xff) return null; if (bytes[i + 1] >= 0xc0 && bytes[i + 1] <= 0xc3) return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) }; } return null; };
check('share images: og:image is a 1200x630 JPEG and "Baixar imagem" downloads the square one', async () => {
  const manifest = await (await fetch(`${base}/manifest.json`)).json(), index = await (await fetch(`${base}/${manifest.base}/index.json`)).json();
  if (!index.shareImages) return;
  const p = index.people[0], slug = p.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), route = `deputado/${p.id}-${slug}`;
  const html = await (await fetch(`${base}/${route}`)).text(), meta = key => new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`).exec(html)?.[1];
  assert.equal(meta('twitter:card'), 'summary_large_image'); assert.equal(meta('og:image:width'), '1200'); assert.equal(meta('og:image:height'), '630'); assert.equal(meta('og:image:type'), 'image/jpeg');
  const res = await fetch(base + new URL(meta('og:image')).pathname), bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(res.status, 200); assert.equal(res.headers.get('content-type'), 'image/jpeg'); assert.deepEqual(jpegBox(bytes), { width: 1200, height: 630 }); assert.ok(bytes.length < 300 * 1024, `og:image with ${bytes.length} bytes`);
  const page = await at(1440, { search: route });
  try {
    const button = page.locator('#detail [data-action="share-image"]'); await button.waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    assert.ok(download.suggestedFilename().endsWith('.jpg'));
    assert.deepEqual(jpegBox(await require('node:fs/promises').readFile(await download.path())), { width: 1080, height: 1080 });
  } finally { await page.close(); }
});
check('senator share images: og:image is a 1200x630 JPEG and "Baixar imagem" downloads the square one', async () => {
  const shareRes = await fetch(`${base}/senadores/share/index.json`);
  if (shareRes.status !== 200) return;
  const shareIndex = await shareRes.json(), [id] = Object.keys(shareIndex);
  assert.ok(id, 'senator share index has an entry');
  const slugs = await (await fetch(`${base}/slugs.json`)).json(), slug = slugs.senador?.[id];
  assert.equal(typeof slug, 'string', `slug for senator ${id}`);
  const route = `senador/${id}-${slug}`;
  const html = await (await fetch(`${base}/${route}`)).text(), meta = key => new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`).exec(html)?.[1];
  assert.equal(meta('twitter:card'), 'summary_large_image'); assert.equal(meta('og:image:width'), '1200'); assert.equal(meta('og:image:height'), '630'); assert.equal(meta('og:image:type'), 'image/jpeg');
  const res = await fetch(base + new URL(meta('og:image')).pathname), bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(res.status, 200); assert.equal(res.headers.get('content-type'), 'image/jpeg'); assert.deepEqual(jpegBox(bytes), { width: 1200, height: 630 }); assert.ok(bytes.length < 300 * 1024, `og:image with ${bytes.length} bytes`);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await page.goto(`${base}/${route}`);
    const button = page.locator('#detail [data-action="senator-share-image"]'); await button.waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    assert.equal(download.suggestedFilename(), `clareia-senador-${id}.jpg`);
    assert.deepEqual(jpegBox(await require('node:fs/promises').readFile(await download.path())), { width: 1080, height: 1080 });
  } finally { await page.close(); }
});
check('the profile panel links each social network the deputy informed, and shows nothing for one without', async () => {
  const { index } = await published(), p = index.people.find(q => q.social?.length), none = index.people.find(q => !q.social);
  needCase(p && none, 'the published data has deputies with and without social links');
  for (const [q, links] of [[p, p.social], [none, []]]) {
    const slug = q.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), page = await at(390, { search: `deputado/${q.id}-${slug}` });
    try {
      await page.waitForSelector('#detail[open] .profile-head');
      const shown = await page.locator('#detail .social-links a').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.getAttribute('aria-label'), a.target, a.rel]));
      assert.deepEqual(shown, links.map(l => [l.url, `${l.network} de ${q.name}`, '_blank', 'noopener noreferrer']), `social links of ${q.name}`);
      assert.equal(await page.locator('#detail .social-links').count(), links.length ? 1 : 0, 'no empty social block');
      assert.deepEqual(page.errors, []);
    } finally { await page.close(); }
  }
});
check('record amount visible', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width);
    for (const id of await peopleOf(page)) {
      await openRecords(page, id);
      await settle(page);
      const result = await page.evaluate(() => {
        const dialog = document.querySelector('#detail');
        const box = dialog.getBoundingClientRect();
        const amounts = [...dialog.querySelectorAll('.record-amount, tbody tr td:nth-child(3)')];
        const outside = amounts.filter(el => { const r = el.getBoundingClientRect(); return r.left < box.left - 0.5 || r.right > box.right + 0.5; }).length;
        const row = dialog.querySelector('.record-row');
        return {
          amounts: amounts.length, outside, rows: dialog.querySelectorAll('.record-row').length,
          scroll: [dialog.scrollWidth, dialog.clientWidth],
          rowDisplay: row && getComputedStyle(row).display,
          table: !!dialog.querySelector('table') && getComputedStyle(dialog.querySelector('table')).display === 'table',
          total: !!dialog.querySelector('.record-list-total'),
        };
      });
      assert.ok(result.amounts > 0, `amounts at ${width}`);
      assert.equal(result.outside, 0, `amount outside the dialog at ${width} for ${id}`);
      assert.ok(result.scroll[0] <= result.scroll[1], `dialog scroll ${result.scroll} at ${width}`);
      assert.ok(result.rows > 0 && result.rows === result.amounts, `.record-row hooks at ${width}: ${result.rows}/${result.amounts}`);
      assert.ok(result.total, 'record-list-total');
      if (width > 600) assert.ok(result.table, 'desktop keeps a table');
      else assert.notEqual(result.rowDisplay, 'table-row', 'mobile uses stacked rows');
      await page.keyboard.press('Escape');
      await settle(page);
    }
    await page.close();
  }
});

check('records sorted', async () => {
  const page = await at(1440);
  const data = await published(page);
  for (const person of (await peopleOf(page)).map(id => data.byId.get(id))) {
    await openRecords(page, person.id);
    const ids = await page.locator('#detail [data-action=record]').evaluateAll(els => els.map(el => el.dataset.record));
    const byId = new Map(person.records.map(r => [r.id, r]));
    const shown = ids.map(id => byId.get(id));
    assert.ok(shown.every(Boolean), 'every row maps to a published record');
    for (let i = 1; i < shown.length; i++) {
      const a = shown[i - 1], b = shown[i];
      assert.ok(a.month < b.month || (a.month === b.month && a.cents >= b.cents), `${person.name}: row ${i} out of order`);
    }
    await page.keyboard.press('Escape');
    await settle(page);
  }
  await page.close();
});

check('dates formatted', async () => {
  const page = await at(1440);
  const data = await published(page);
  const person = data.byId.get((await peopleOf(page))[0]);
  await openRecords(page, person.id);
  const id = await page.locator('#detail [data-action=record]').first().evaluate(el => el.dataset.record);
  await page.locator('#detail [data-action=record]').first().click();
  const detail = clean(await page.locator('#detail-body').innerText());
  const published_ = person.records.find(r => r.id === id).date;
  const [y, m, d] = published_.slice(0, 10).split('-');
  assert.ok(detail.includes(`Emissão informada: ${d}/${m}/${y}`), `date ${d}/${m}/${y} in: ${detail.match(/Emissão informada: \S+/)}`);
  assert.doesNotMatch(detail, /T\d\d:\d\d/, 'no ISO time in the detail');
  await page.close();
});

check('keyboard drill', async () => {
  const page = await at(1440);
  const tabTo = async (predicate, limit, label) => {
    for (let i = 0; i < limit; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(predicate)) return;
    }
    assert.fail(`Tab never reached ${label}`);
  };
  await tabTo(() => document.activeElement?.id === 'total', 80, 'the hero value');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#detail[open]');
  await settle(page);
  await tabTo(() => document.activeElement?.dataset?.action === 'records', 10, 'Ver registros');
  await page.keyboard.press('Enter');
  await recordsShown(page);
  await tabTo(() => !!document.activeElement?.closest('#detail .record-row'), 10, 'the first record row');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#detail-title').textContent === 'O registro por trás do valor');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  await page.close();
});

check('bar values fit', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width);
    await page.locator('.bar-section').scrollIntoViewIfNeeded();
    const rows = await page.evaluate(() => [...document.querySelectorAll('.bar-section .bar-row')].map(row => {
      const box = row.getBoundingClientRect(), value = row.querySelector('.bar-value').getBoundingClientRect();
      const name = row.querySelector('.bar-name').getBoundingClientRect(), track = row.querySelector('.track').getBoundingClientRect();
      return { overflow: value.right - box.right, sameLine: value.top < name.bottom - 1, track: [track.width, track.height] };
    }));
    assert.ok(rows.length >= 3, 'bar rows');
    for (const row of rows) {
      assert.ok(row.overflow <= 0.5, `value overflows its row by ${row.overflow}px at ${width}`);
      assert.ok(row.track[0] > 20 && row.track[1] > 0, `bar visible at ${width}: ${row.track}`);
      if (width <= 600) assert.ok(!row.sameLine, 'name and value share a line at 390');
    }
    await page.close();
  }
});

check('category labels', async () => {
  const page = await at(1440);
  const data = await published(page);
  const names = Object.keys(data.categories);
  const body = await page.evaluate(() => document.body.innerText);
  for (const name of names) assert.ok(!body.includes(name), `official name on the page: ${name}`);
  const labels = await page.evaluate(names => names.map(n => window.ClareiaData.label(n)), names);
  assert.ok(labels.includes('Passagens aéreas') && labels.includes('Divulgação do mandato'), labels.join(' | '));
  await page.locator('.bar-row').first().click();
  await page.waitForSelector('#detail[open]');
  const dialog = clean(await page.locator('#detail-body').innerText());
  assert.ok(dialog.includes('Nome na fonte: '), 'person dialog shows the official name');
  assert.ok(names.every(n => !dialog.includes(n) || dialog.includes(`Nome na fonte: ${n}`)), 'official name only as "Nome na fonte"');
  await page.keyboard.press('Escape');
  await settle(page);
  await page.locator('.donut-legend [data-p-highlight]').first().click();
  await page.locator('[data-p-drill]').first().click();
  await page.waitForSelector('#detail[open]');
  assert.ok(clean(await page.locator('#detail-body').innerText()).includes('Nome na fonte: '), 'category dialog shows the official name');
  await page.close();
});

check('search matches display labels and official names', async () => {
  const page = await at(1440);
  const category = await page.evaluate(() => { window.Clareia.ask('quem gastou mais com divulgação'); return window.Clareia.state.category; });
  assert.equal(category, 'DIVULGAÇÃO DA ATIVIDADE PARLAMENTAR.', 'a category term finds the official category');
  const param = await page.evaluate(() => new URLSearchParams(location.search).get('categoria'));
  assert.equal(param, 'DIVULGAÇÃO DA ATIVIDADE PARLAMENTAR.', 'URL keeps the official name');
  const official = await page.evaluate(() => { window.Clareia.ask('quem gastou mais com combustiveis'); return window.Clareia.state.category; });
  assert.equal(official, 'COMBUSTÍVEIS E LUBRIFICANTES.', 'official words still match');
  await page.close();
});

check('month chart covers the period', async () => {
  const page = await at(1440);
  const info = await page.evaluate(() => {
    const D = window.ClareiaData, svg = document.querySelector('.linked-lines');
    const rect = el => el.getBoundingClientRect();
    const ticks = [...svg.querySelectorAll('.y-tick')].map(rect), labels = [...svg.querySelectorAll('.line-label')].map(rect);
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const parse = c => (c.match(/\d+/g) || []).slice(0, 3).map(Number);
    const strokes = [...svg.querySelectorAll('path[stroke]')].map(p => parse(getComputedStyle(p).stroke));
    return {
      axis: [...svg.querySelectorAll('text')].map(t => t.textContent.trim()).filter(t => D.monthNames.includes(t)),
      coverage: D.coverage.map(i => D.monthNames[i]),
      sliders: document.querySelectorAll('#linked-from, #linked-to').length,
      ticks: ticks.length, labels: labels.length, clash: labels.some(l => ticks.some(t => hit(l, t))),
      strokes, distance: strokes.length === 2 ? strokes[0].reduce((n, v, i) => n + Math.abs(v - strokes[1][i]), 0) : 0,
    };
  });
  assert.deepEqual(info.axis, info.coverage, 'x-axis shows exactly the coverage months');
  if (info.coverage.length < 3) assert.equal(info.sliders, 0, 'no range input below 3 months');
  assert.ok(info.ticks > 0 && info.labels === 2, `y ticks ${info.ticks}, series labels ${info.labels}`);
  assert.ok(!info.clash, 'series labels intersect y-tick labels');
  assert.ok(info.distance > 200, `series colors too similar: ${JSON.stringify(info.strokes)}`);
  await page.close();
});

check('donut panel', async () => {
  const page = await at(1440);
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  const slack = await page.evaluate(() => {
    const panel = document.querySelector('.donut-panel'), box = panel.getBoundingClientRect();
    return box.bottom - Math.max(...[...panel.children].map(c => c.getBoundingClientRect().bottom));
  });
  assert.ok(slack <= 32, `donut card has ${Math.round(slack)}px of empty space under its content`);
  assert.ok(clean(await page.locator('.donut-readout').innerText()).includes('Selecione uma fatia ou uma linha da legenda'), 'prompt text');
  assert.equal(await page.locator('.category-path').count(), 0, 'no category link list');
  assert.doesNotMatch(clean(await page.locator('#despesas').innerText()), /Explorar .*↗/, 'no "Explorar … ↗"');
  const legend = page.locator('.donut-legend [data-p-highlight]:not(:disabled)');
  const first = await legend.nth(0).getAttribute('data-p-highlight'), second = await legend.nth(1).getAttribute('data-p-highlight');
  await legend.nth(0).click();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('.donut-legend [aria-pressed=true]').getAttribute('data-p-highlight'), second, 'ArrowDown moves the selection');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.pHighlight), second, 'focus follows');
  const data = await published(page);
  const value = brl(data.categories[second]);
  assert.equal(clean(await page.locator('.donut-hole strong').innerText()), clean(value), 'center shows the exact value');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.locator('.donut-legend [aria-pressed=true]').getAttribute('data-p-highlight'), first, 'ArrowUp moves back');
  const links = clean(await page.locator('#despesas').innerText()).match(/Ver fornecedores de [^→]+→/g) || [];
  assert.equal(links.length, 1, `one supplier link: ${links}`);
  await page.close();
});

check('negative category', async () => {
  const page = await at(1440);
  const data = await published(page);
  const found = Object.entries(data.categories).find(([, c]) => c < 0);
  needCase(found, 'the published sample has a negative category');
  const [name, cents] = found;
  await page.locator('#despesas [data-p=more-cats]').click();
  const row = page.locator(`.donut-legend [data-p-highlight="${name}"]`);
  const rowText = clean(await row.innerText());
  assert.ok(rowText.includes(clean(brl(cents))), `exact negative value in the row: ${rowText}`);
  assert.ok(/ajuste/.test(rowText), 'row says ajuste');
  assert.equal(await page.locator(`[data-donut-slice][data-p-highlight="${name}"]`).count(), 0, 'no slice for the negative category');
  await page.close();
});

check('comparison keeps the two people side by side on mobile', async () => {
  const page = await at(390);
  await page.locator('#comparacao').scrollIntoViewIfNeeded();
  const info = await page.evaluate(() => {
    const [a, b] = [...document.querySelectorAll('.compare-person')].map(el => el.getBoundingClientRect());
    const rows = [...document.querySelectorAll('.compare-category')].map(row => {
      const label = row.querySelector('b').getBoundingClientRect();
      return { height: label.height, lines: Math.round(label.height / parseFloat(getComputedStyle(row.querySelector('b')).lineHeight || 16)), right: row.getBoundingClientRect().right };
    });
    return { stacked: b.left >= a.right - 1 && Math.abs(b.top - a.top) < 4, rows, scroll: document.documentElement.scrollWidth <= innerWidth };
  });
  assert.ok(info.stacked, 'the two people sit side by side');
  assert.ok(info.scroll, 'no horizontal scroll');
  assert.ok(info.rows.every(r => r.lines <= 2 && r.right <= 390), `category labels: ${JSON.stringify(info.rows)}`);
  await page.close();
});

check('comparison aligns the representative pickers and profiles with their bars', async () => {
  for (const width of [1440, 760, 390]) {
    const page = await at(width);
    try {
      const centers = await page.locator('#comparacao').evaluate(section => {
        const center = node => {
          const rect = node.getBoundingClientRect();
          return rect.left + rect.width / 2;
        };
        const pickers = [...section.querySelectorAll('.compare-controls > .person-pick')].map(center);
        const profiles = [...section.querySelectorAll('.comparison-board .compare-person')].map(center);
        const tracks = [...section.querySelectorAll('.compare-category')].map(row =>
          ['.left-bar', '.right-bar'].map(selector => center(row.querySelector(selector))));
        return {pickers, profiles, tracks};
      });
      assert.ok(centers.tracks.length, `comparison renders bars at ${width}`);
      for (const row of centers.tracks) {
        for (const [side, center] of row.entries()) {
          assert.ok(Math.abs(centers.pickers[side] - center) <= 1, `picker follows bar ${side} at ${width}`);
          assert.ok(Math.abs(centers.profiles[side] - center) <= 1, `profile follows bar ${side} at ${width}`);
        }
      }
    } finally { await page.close(); }
  }
});

const searchFor = async (page, q) => { await page.locator('#query').fill(q); await page.locator('#query').press('Enter'); await page.waitForTimeout(400); };

check('search filter is visible', async () => {
  const page = await at(1440);
  await searchFor(page, 'quem gastou mais com passagens');
  const sentence = await text(page.locator('#editorial-feature'));
  assert.match(sentence, /em passagens aéreas/, `Destaque names the filter: ${sentence}`);
  const chip = page.locator('#scope-chip');
  assert.ok(await chip.isVisible(), 'chip visible');
  assert.match(await text(chip), /✕/, 'chip has a close mark');
  assert.match(await text(chip), /Passagens aéreas/);
  await page.evaluate(() => scrollTo(0, 2400));
  await page.waitForTimeout(300);
  const dock = page.locator('.section-dock #dock-filter');
  assert.ok(await dock.isVisible(), 'filter visible in the dock');
  assert.match(await text(dock), /Passagens aéreas/);
  const box = await dock.boundingBox();
  assert.ok(box.y >= 0 && box.y < 120, 'dock filter is inside the sticky dock');
  await searchFor(page, 'quem votou melhor');
  assert.ok(await page.locator('.answer-message').count(), 'out-of-scope answer shown');
  assert.ok(await chip.isHidden(), 'chip cleared');
  assert.ok(await dock.isHidden(), 'dock filter cleared');
  assert.equal(await page.evaluate(() => window.Clareia.state.category), 'Todas', 'filter cleared');
  await page.close();
});

check('filtered mobile', async () => {
  const page = await at(390);
  await searchFor(page, 'quem gastou mais com passagens');
  const data = await published(page);
  const filtered = data.people.flatMap(p => p.records).filter(r => r.category === 'PASSAGEM AÉREA - SIGEPA').reduce((n, r) => n + r.cents, 0);
  assert.ok(filtered > 0, 'the published sample has air-ticket expenses');
  const expected = brlCompact(filtered);
  await page.evaluate(() => document.querySelector('#panorama').scrollIntoView());
  // The total counts up once the panorama scrolls into view; a longer page only delays it.
  await page.waitForFunction(value => document.querySelector('[data-p-summary=expenses] strong')?.innerText.replace(/\s+/g, ' ').trim() === value, clean(expected), { timeout: 5000 }).catch(() => {});
  assert.equal(await text(page.locator('[data-p-summary=expenses] strong')), clean(expected), 'panorama total equals the filtered sum');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll');
  await page.close();
});

check('short heading hierarchy', async () => {
  const page = await at(1440);
  const found = await page.evaluate(() => {
    const visible = el => el.offsetParent && !el.closest('dialog') && !el.classList.contains('sr-only');
    const pick = (selector, skip) => [...document.querySelectorAll(selector)].filter(el => visible(el) && !el.closest(skip)).map(el => {
      const s = getComputedStyle(el);
      return { text: el.textContent.trim().slice(0, 30), size: parseFloat(s.fontSize), spacing: parseFloat(s.letterSpacing) / parseFloat(s.fontSize) };
    });
    return {
      h1: pick('h1', 'x'),
      // The universe label and the compact following band have their own scale.
      h2: pick('main section h2, .full-portal section h2', '.bar-section, .universe, #home-following'),
      h3: pick('main section h3, .full-portal section h3', '.person-name, .directory-person, .timeline-event'),
    };
  });
  assert.ok(found.h2.length >= 5, 'section h2 found');
  assert.ok(found.h3.length >= 5, 'section h3 found');
  assert.equal(new Set(found.h2.map(h => h.size)).size, 1, `one h2 size: ${JSON.stringify(found.h2.map(h => [h.text, h.size]))}`);
  for (const h of found.h2) assert.ok(Math.abs(h.spacing + 0.035) <= 0.005, `h2 letter-spacing ${h.text}: ${h.spacing.toFixed(4)}em`);
  assert.equal(new Set(found.h3.map(h => h.size)).size, 1, `one h3 size: ${JSON.stringify(found.h3.map(h => [h.text, h.size]))}`);
  assert.ok(found.h3[0].size < found.h2[0].size, 'h3 smaller than h2');
  assert.ok(found.h1[0].size >= 90, `hero h1 keeps its editorial size (${found.h1[0].size})`);
  await page.close();
});

for (const width of [1440, 390]) {
  check(`dock indicator on its rule (${width})`, async () => {
    const page = await at(width);
    for (const id of ['despesas', 'atlas']) {
      await page.evaluate(target => document.getElementById(target).scrollIntoView({ behavior: 'instant' }), id);
      await page.waitForTimeout(700);
      const geometry = await page.evaluate(() => {
        const dock = document.querySelector('.section-dock');
        const link = dock.querySelector('a.current');
        if (!link) return null;
        const after = getComputedStyle(link, '::after');
        const l = link.getBoundingClientRect();
        const d = dock.getBoundingClientRect();
        const top = l.top + parseFloat(after.top);
        const bottom = top + parseFloat(after.height);
        const left = l.left;
        const right = l.left + parseFloat(after.width);
        const hits = [...document.querySelectorAll('main *, .full-portal *')].filter(el => {
          if (dock.contains(el) || el.contains(dock)) return false;
          const r = el.getBoundingClientRect();
          return r.width && r.height && r.top >= d.bottom - 0.5 && r.left < right && r.right > left && r.top < bottom - 0.5;
        }).map(el => el.tagName + '.' + el.className);
        return { bottom, dockBottom: d.bottom, hits };
      });
      assert.ok(geometry, `${id}: current dock link exists`);
      assert.ok(Math.abs(geometry.bottom - geometry.dockBottom) <= 1, `${id}: indicator bottom ${geometry.bottom} vs dock bottom ${geometry.dockBottom}`);
      assert.deepEqual(geometry.hits, [], `${id}: indicator overlaps content below the dock`);
    }
    await page.close();
  });
}

check('ranking tabs aligned', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width);
    const gap = await page.evaluate(() => {
      const tabs = document.querySelector('.editorial-rank .tabs');
      const first = tabs.querySelector('button');
      const node = [...first.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()) || first;
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().left - tabs.getBoundingClientRect().left;
    });
    assert.ok(Math.abs(gap) <= 1, `first tab text offset ${gap}px at ${width}`);
    await page.close();
  }
});

const reach = `(() => {
  const TARGET = 'button,a[href],summary,select,input,textarea,[role=button],[data-action],[data-p],.uf-tile';
  const name = el => (el.getAttribute('aria-label') || el.textContent || String(el.className.baseVal ?? el.className) || el.tagName).replace(/\\s+/g, ' ').trim().slice(0, 40);
  return (el, label) => {
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = [...(el.querySelector('.chart-dot') || el).getClientRects()].sort((a, b) => b.width - a.width)[0] || el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const edges = [[0, -21], [21, 0], [0, 21], [-21, 0]], corners = [[-21, -21], [21, -21], [21, 21], [-21, 21]];
    const pts = (el.matches('.uf-tile') ? edges : [...edges, ...corners]).map(([dx, dy]) => [cx + dx, cy + dy]);
    const fail = [], neighbours = new Set();
    const gap = (a, b) => Math.max(0, a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
    const near = [...document.querySelectorAll(TARGET)].filter(o => o !== el && !el.contains(o) && !o.contains(el) && gap(r, o.getBoundingClientRect()) < 44 && o.getBoundingClientRect().width).map(o => ({ o, b: o.getBoundingClientRect() }));
    for (const [x, y] of pts) {
      const hit = document.elementFromPoint(x, y);
      if (hit && (el === hit || el.contains(hit))) continue;
      const other = hit && hit.closest(TARGET);
      const hitNear = near.find(n => n.o === other);
      // Not clickable here: excused only when the point really hits another target closer than 44px, and named in the report.
      if (hitNear) { neighbours.add(name(other)); continue; }
      fail.push(Math.round(x - cx) + ',' + Math.round(y - cy) + ' hits ' + (hit ? hit.tagName + '.' + String(hit.className.baseVal ?? hit.className).slice(0, 30) : 'nothing'));
    }
    return { label, name: name(el), fail, neighbours: [...neighbours] };
  };
})()`;

// Samples the corners and edge midpoints of a 44x44 box centred on each target; a hit on another target closer than 44px is an exception, listed by name.
async function measureTargets(page, selectors) {
  const report = { fails: [], exceptions: [] };
  for (const [label, selector] of selectors) {
    const results = await page.evaluate(({ selector, label, reach }) => {
      const measure = eval(reach);
      return [...document.querySelectorAll(selector)].filter(el => { const r = el.getBoundingClientRect(); return (r.width || r.height) && getComputedStyle(el).visibility !== 'hidden' && !el.disabled; }).map(el => measure(el, label));
    }, { selector, label, reach });
    if (!results.length) report.fails.push(`${label}: none found`);
    for (const r of results) {
      if (r.fail.length) report.fails.push(`${label} "${r.name}": ${r.fail.join('; ')}`);
      else if (r.neighbours.length) report.exceptions.push(`${label} "${r.name}" shares its box with ${r.neighbours.join(', ')}`);
    }
  }
  return report;
}

check('real footer newsletter link', async () => {
  const page = await at(1440);
  await page.waitForSelector('.footer-links');
  const link = page.locator('.footer-links a[href="https://clareiaorg.substack.com"]');
  assert.equal(await link.count(), 1);
  assert.equal(await link.getAttribute('rel'), 'noopener');
  assert.equal(await link.getAttribute('target'), '_blank');
});

for (const width of [1440, 768, 390]) {
  check(`real 44px targets (${width})`, async () => {
    const page = await at(width);
    await openMobileSections(page, 'despesas', 'atlas', 'comparacao');
    await page.waitForTimeout(1200);
    const main = await measureTargets(page, [
      ['header search', '.header-search'], ['value button', '.value-button'], ['footer links', '.footer-links a, .footer-links button'],
      ['swap', '.swap-button'], ['Visão inicial', '[data-p=map-reset]'], ['chart point', '.chart-point'], ['legend row', '.donut-legend [data-p-highlight]'],
      ['panorama stat', '[data-p-summary]'], ['map tile', '.uf-tile'],
    ]);
    await page.locator('.bar-row').first().click();
    await page.waitForSelector('#detail[open]');
    await page.locator('#detail [data-action=records]').click();
    await recordsShown(page);
    const list = await measureTargets(page, [['dialog close', '#detail .close-button'], ['record Conferir', '#detail .record-go button'], ['dialog buttons', '#detail .action-row button']]);
    await page.locator('#detail .record-row').first().click();
    await page.waitForTimeout(300);
    const detail = await measureTargets(page, [
      ['dialog close', '#detail .close-button'], ['dialog buttons', '#detail .action-row a, #detail .dialog-body > .text-button'], ['Rastreabilidade', '#detail summary'],
    ]);
    const dialog = { fails: [...list.fails, ...detail.fails], exceptions: [...list.exceptions, ...detail.exceptions] };
    for (const e of [...main.exceptions, ...dialog.exceptions]) console.log(`  EXCEPTION (${width}) ${e}`);
    assert.deepEqual([...main.fails, ...dialog.fails], [], `targets whose 44x44 box is not clickable at ${width}`);
    await page.close();
  });
}

for (const width of [1440, 768, 390]) {
  check(`real 44px targets: month bars (${width})`, async () => {
    const page = await at(width);
    await openMobileSections(page, 'despesas');
    await page.waitForTimeout(1200);
    const report = await measureTargets(page, [['month bar', '.p-mini-bars button']]);
    for (const e of report.exceptions) console.log(`  EXCEPTION (${width}) ${e}`);
    assert.deepEqual(report.fails, [], `month bars whose 44x44 box is not clickable at ${width}`);
    await page.close();
  });
}

check('no "reembols" in the interface', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width);
    await openMobileSections(page, 'despesas', 'atlas', 'comparacao');
    const scan = () => page.evaluate(() => {
      const labels = [...document.querySelectorAll('[aria-label],[title],[alt],[placeholder]')].flatMap(e => ['aria-label', 'title', 'alt', 'placeholder'].map(a => e.getAttribute(a) || ''));
      return [document.body.innerText, ...labels, ...[...document.querySelectorAll('dialog')].map(d => d.textContent)].join('\n');
    });
    const found = [];
    const look = async step => { if (/reembols/i.test(await scan())) found.push(step); };
    await look('page');
    await page.locator('.bar-row').first().click(); await page.waitForSelector('#detail[open]'); await look('evidence');
    await page.locator('#detail [data-action=records]').click(); await look('records');
    await page.keyboard.press('Escape');
    await page.locator('.portrait-button').first().click(); await page.waitForSelector('#detail[open]'); await look('profile');
    await page.keyboard.press('Escape');
    await page.locator('#universo summary').click();
    for (const sel of ['[data-p-summary=expenses]', '#despesas [data-p=spend-evidence]', '[data-p=map-evidence]', '[data-p=compare-evidence]', '[data-action=methodology]']) {
      await page.locator(sel).first().click(); await page.waitForSelector('#detail[open]'); await look(sel); await page.keyboard.press('Escape');
    }
    await page.locator('#despesas .donut-legend [data-p-highlight]').first().click();
    await page.locator('#despesas [data-p-drill]').click(); await look('supplier dialog'); await page.keyboard.press('Escape');
    await page.locator('[data-p=map-metric][data-value=average]').click(); await look('map average');
    assert.deepEqual(found, [], `"reembols" found at ${width}`);
    await page.close();
  }
});

check('panorama dialog reuses the record rows', async () => {
  const page = await at(1440);
  const data = await published(page);
  await page.locator('[data-p-summary=expenses]').click();
  await page.waitForSelector('#detail[open] [data-p-evidence-person]');
  const expected = Number((await page.locator('#evidence-people tbody tr').first().locator('td').nth(1).innerText()).replace(/\D/g, ''));
  await firstEvidencePerson(page);
  const info = await page.evaluate(() => {
    const d = document.querySelector('#detail');
    const rows = [...d.querySelectorAll('.record-row')].map(r => ({
      when: r.querySelector('.record-when').childNodes[0].textContent.trim(), amount: r.querySelector('.record-amount').textContent,
      supplier: !!r.querySelector('.record-supplier'), meta: !!r.querySelector('.record-meta'), go: !!r.querySelector('.record-go button'),
      hasId: Boolean(r.dataset.record) && r.textContent.includes(r.dataset.record),
    }));
    return { rows, note: d.querySelector('.records-note').textContent.trim(), text: d.innerText, months: window.ClareiaData.monthNames };
  });
  assert.equal(info.rows.length, expected, 'one row per record counted for that deputy');
  assert.ok(data.people.some(p => p.records.length === expected), 'count matches a published file');
  assert.ok(info.rows.every(r => r.supplier && r.meta && r.go), 'supplier, category/document line and Conferir on every row');
  assert.ok(!info.rows.some(r => r.hasId), 'no record id as visible text');
  assert.doesNotMatch(info.text, /[0-9a-f]{24,}/i, 'no hash in the dialog text');
  assert.doesNotMatch(info.note, /[·•\-–]\s*$/, `scope line ends with a separator: ${info.note}`);
  const cents = s => Math.round(parseFloat(s.replace(/[^\d,\-−]/g, '').replace('−', '-').replace('.', '').replace(',', '.')) * 100);
  const order = info.rows.map(r => [info.months.indexOf(r.when.split('/')[0]), cents(r.amount)]);
  for (let i = 1; i < order.length; i++) assert.ok(order[i][0] > order[i - 1][0] || (order[i][0] === order[i - 1][0] && order[i][1] <= order[i - 1][1]), `default record ordering broken at row ${i}`);
  await page.locator('#detail .record-row').first().click();
  assert.match(await text(page.locator('#detail-title')), /registro/i, 'a row opens the record detail');
  await page.close();
});

check('supplier note names companies and individuals', async () => {
  const page = await at(1440);
  const body = clean(await page.evaluate(() => document.body.innerText));
  assert.ok(body.includes("Fornecedores com CNPJ aparecem pela razão social, que pode ser o nome de um empresário individual. Pessoa física sem CNPJ aparece como 'Fornecedor pessoa física'. Nomes de fornecedores sem CNPJ válido que não parecem de empresa não são exibidos, para proteger possíveis pessoas físicas."), 'N5 note');
  assert.ok(!body.includes('Fornecedor pessoa física aparece sem nome'), 'old note gone');
  await page.close();
});

check('per-month bars label months and values', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width);
    const data = await published(page);
    const info = await page.evaluate(() => {
      const D = window.ClareiaData;
      return { coverage: D.coverage, names: D.monthNames, bars: [...document.querySelectorAll('.p-mini-bars button')].map(b => {
        const small = b.querySelector('small'), bar = b.querySelector(':scope > span:not(.bar-value)'), value = b.querySelector('.bar-value');
        return { aria: b.getAttribute('aria-label'), label: small && small.textContent.trim(), value: value && value.textContent.replace(/\s+/g, ' ').trim(), valueBottom: value && value.getBoundingClientRect().bottom, barTop: bar && bar.getBoundingClientRect().top };
      }) };
    });
    assert.equal(info.bars.length, info.coverage.length, 'one bar per covered month');
    info.bars.forEach((b, k) => {
      assert.equal(b.label, info.names[info.coverage[k]], 'label comes from the data (Jan/Fev)');
      const month = data.people.flatMap(p => p.records).filter(r => r.month === info.coverage[k] + 1).reduce((n, r) => n + r.cents, 0);
      // With more than six months each bar is too narrow for a full value, so it shows a short one and keeps the exact value in its aria-label.
      assert.equal(b.value, info.bars.length > 6 ? shortValue(month) : clean(brlCompact(month)), `value of ${b.label} equals the published records`);
      assert.ok(b.aria.includes(brl(month)), `exact value of ${b.label} in its aria-label: ${b.aria}`);
      assert.ok(b.valueBottom <= b.barTop + 0.5, 'value sits above the bar');
    });
    await page.close();
  }
});

check('record detail spacing and buttons', async () => {
  const page = await at(1440);
  const styles = () => page.evaluate(() => [...document.querySelectorAll('#detail .action-row a, #detail .action-row button')].map(b => { const s = getComputedStyle(b); return { primary: b.classList.contains('primary'), line: s.textDecorationLine, bg: s.backgroundColor, border: s.borderTopColor, color: s.color, radius: s.borderTopLeftRadius, text: b.textContent.trim() }; }));
  await openRecords(page, (await peopleOf(page))[0]);
  const fromList = await styles();
  await page.locator('#detail .record-row').first().click();
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const row = document.querySelector('#detail .action-row'), notice = row.nextElementSibling;
    return { gap: notice.getBoundingClientRect().top - row.getBoundingClientRect().bottom, notice: notice.textContent.slice(0, 30) };
  });
  const buttons = [...fromList, ...await styles()];
  assert.ok(info.gap >= 8 - 0.5 && info.gap <= 8.5, `gap before the notice is ${info.gap}px: ${info.notice}`);
  assert.ok(buttons.every(b => !b.line.includes('underline')), `underlined button: ${JSON.stringify(buttons.filter(b => b.line.includes('underline')))}`);
  const secondary = buttons.filter(b => !b.primary);
  assert.ok(secondary.length >= 2, 'secondary buttons found');
  assert.equal(new Set(secondary.map(b => [b.bg, b.border, b.color, b.radius].join('|'))).size, 1, `one secondary button style: ${JSON.stringify(secondary)}`);
  await page.close();
});

check('Ver registros is the solid primary', async () => {
  const page = await at(1440);
  await page.locator('.bar-row').first().click();
  await page.waitForSelector('#detail[open]');
  const s = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('#detail [data-action=records]')); return { bg: c.backgroundColor, color: c.color }; });
  assert.ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(s.bg), `Ver registros background is ${s.bg}`);
  assert.notEqual(s.bg, s.color, 'text differs from the fill');
  await page.close();
});

check('out-of-scope search brings the answer into view (390)', async () => {
  const page = await at(390);
  await searchFor(page, 'quem votou melhor');
  await page.waitForTimeout(900);
  const box = await page.evaluate(() => { const r = document.querySelector('.answer-message').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
  assert.ok(box.top >= 0 && box.bottom <= box.h, `answer at ${Math.round(box.top)}-${Math.round(box.bottom)} of ${box.h}`);
  await page.close();
});

check('arrow keys move the donut legend selection', async () => {
  const page = await at(1440);
  const rows = page.locator('#despesas .donut-legend [data-p-highlight]');
  await rows.first().focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#despesas .donut-legend [aria-pressed=true]').count(), 1);
  const first = await page.locator('#despesas .donut-legend [aria-pressed=true]').getAttribute('data-p-highlight');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  const second = await page.locator('#despesas .donut-legend [aria-pressed=true]').getAttribute('data-p-highlight');
  assert.notEqual(first, second, 'selection moved');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.pHighlight), second, 'focus follows the selection');
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#despesas .donut-legend [aria-pressed=true]').getAttribute('data-p-highlight'), first, 'ArrowUp goes back');
  await page.close();
});


check('logo is vector', async () => {
  const page = await at(1440);
  const logos = await page.evaluate(() => ['.site-header .logo', '.footer .logo'].map(sel => {
    const logo = document.querySelector(sel);
    const all = [logo, ...logo.querySelectorAll('*')];
    return {
      sel,
      inlineSvg: !!logo.querySelector('svg[aria-label="Clareia"]'),
      textNodes: logo.querySelectorAll('text').length + (logo.textContent.trim() ? 1 : 0),
      arial: all.filter(el => /arial/i.test(getComputedStyle(el).fontFamily)).map(el => el.tagName),
    };
  }));
  for (const l of logos) {
    assert.ok(l.inlineSvg, `${l.sel}: inline svg with aria-label="Clareia"`);
    assert.equal(l.textNodes, 0, `${l.sel}: wordmark is outlines, not text`);
    assert.deepEqual(l.arial, [], `${l.sel}: no element computes Arial`);
  }
  await page.close();
});

check('map starts neutral', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width);
    await openMobileSections(page, 'atlas');
    const data = await published(page);
    const state = await page.evaluate(async () => {
      const manifest = await fetch('/manifest.json').then(r => r.json());
      const index = await fetch(`/${manifest.base}/index.json`).then(r => r.json());
      return {
        uf: Object.fromEntries(index.people.map(p => [p.id, p.uf])),
        selected: document.querySelectorAll('.uf-tile.selected, .uf-tile[aria-pressed=true]').length,
        detail: document.querySelector('#atlas-detail').innerText.replace(/\s+/g, ' '),
        tiles: [...document.querySelectorAll('.uf-tile.has-data')].map(t => ({ uf: t.dataset.pUf, lines: [...t.querySelectorAll('text')].map(x => x.textContent.trim()) })),
      };
    });
    assert.equal(state.selected, 0, `no tile selected on load at ${width}`);
    assert.match(state.detail, /Escolha um estado/, `prompt at ${width}`);
    const byUf = {};
    for (const p of data.people) byUf[state.uf[p.id]] = (byUf[state.uf[p.id]] || 0) + p.records.reduce((n, r) => n + r.cents, 0);
    assert.ok(state.tiles.length > 0, 'tiles with data exist');
    for (const t of state.tiles) {
      const expected = tileText(byUf[t.uf]);
      assert.deepEqual(t.lines, [t.uf, expected], `${t.uf} tile shows its compact value at ${width}`);
    }
    await page.locator('[data-p-uf=SP]').click();
    assert.equal(await page.locator('.uf-tile.selected').count(), 1, 'clicking a tile selects it');
    await page.locator('[data-p=map-reset]').click();
    assert.equal(await page.locator('.uf-tile.selected').count(), 0, 'reset returns to neutral');
    assert.match(await text(page.locator('#atlas-detail')), /Escolha um estado/);
    await page.close();
  }
});

check('launcher at 390', async () => {
  const page = await at(390);
  const shown = () => page.evaluate(() => { const l = document.querySelector('.assistant-launcher'), s = getComputedStyle(l); return s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.05; });
  for (const y of [0, 150, 300, 450, 600]) {
    await page.evaluate(y => scrollTo(0, y), y);
    await page.waitForTimeout(400);
    const inView = await page.evaluate(() => { const r = document.querySelector('#query').getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    if (inView) assert.ok(!(await shown()), `launcher visible with #query in view at scroll ${y}`);
  }
  await page.evaluate(() => scrollTo(0, 2400));
  await page.waitForTimeout(400);
  assert.ok(await shown(), 'launcher visible far below the search');
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(400);
  const overlap = await page.evaluate(() => {
    const note = document.querySelector('.editorial-handwritten').getBoundingClientRect();
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return ['.hero-portrait .photo', '.section-dock'].map(s => [s, document.querySelector(s)]).filter(([, el]) => el && hit(note, el.getBoundingClientRect())).map(([s]) => s);
  });
  assert.deepEqual(overlap, [], 'the handwritten note overlaps');
  await page.close();
});

check('hero value affordance', async () => {
  const page = await at(1440);
  const underline = () => page.evaluate(() => getComputedStyle(document.querySelector('#total')).textDecorationLine);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#total')).cursor), 'pointer');
  await page.locator('#total').hover();
  await page.waitForTimeout(250);
  assert.match(await underline(), /underline/, 'underline on hover');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(250);
  await page.keyboard.press('Tab');
  await page.evaluate(() => document.querySelector('#total').focus());
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'total');
  await page.waitForTimeout(250);
  assert.match(await underline(), /underline/, 'underline on focus');
  await page.close();
});

check('closing band', async () => {
  const page = await at(1440);
  const band = await page.evaluate(() => {
    const el = document.querySelector('#perguntar');
    const b = el.getBoundingClientRect();
    const rects = [...el.querySelectorAll('h2, p, button, h3, a')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    return { text: el.innerText, left: b.left, right: b.right, rects: rects.map(r => ({ left: r.left, right: r.right })) };
  });
  assert.doesNotMatch(band.text, /\bAPI\b/, 'no "API" in the closing copy');
  const mid = (band.left + band.right) / 2, half = (band.right - band.left) / 2;
  const rightHalf = band.rects.filter(r => r.left >= mid - 1);
  assert.ok(rightHalf.length > 0, 'right half has content');
  assert.ok(Math.max(...rightHalf.map(r => r.right)) >= band.right - 0.12 * half, 'right half content reaches the band edge');
  assert.ok(Math.min(...band.rects.map(r => r.left)) < mid, 'left half has content');
  await page.close();
});

check('mobile comparison', async () => {
  const page = await at(390);
  await openMobileSections(page, 'comparacao');
  const m = await page.evaluate(() => {
    const board = document.querySelector('.comparison-board');
    const people = [...board.querySelectorAll('.compare-person')].map(e => e.getBoundingClientRect());
    const lines = el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return new Set([...range.getClientRects()].map(r => Math.round(r.top / 4))).size;
    };
    const lineCount = el => {
      const cs = getComputedStyle(el);
      const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.25 : parseFloat(cs.lineHeight);
      return Math.round(el.getBoundingClientRect().height / lh);
    };
    const section = document.querySelector('#comparacao').getBoundingClientRect();
    const cats = [...document.querySelectorAll('.compare-category')];
    const overflow = cats.flatMap(c => [...c.children].filter(k => k.getBoundingClientRect().right > section.right + 0.5).map(k => k.textContent.trim()));
    return {
      stacked: people[1].left >= people[0].right - 1 && Math.abs(people[1].top - people[0].top) < 4,
      totals: [...board.querySelectorAll('.compare-total')].map(e => ({ text: e.innerText.replace(/\s+/g, ' '), lines: lines(e) })),
      labels: cats.map(c => ({ text: c.querySelector('b').innerText, lines: lineCount(c.querySelector('b')) })),
      overflow,
      scroll: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  assert.ok(m.stacked, 'the two people sit side by side');
  for (const t of m.totals) assert.equal(t.lines, 1, `arrow stays on the value line: ${t.text}`);
  for (const l of m.labels) assert.ok(l.lines <= 2, `category label ≤ 2 lines: ${l.text} (${l.lines})`);
  assert.deepEqual(m.overflow, [], 'category values stay inside the section');
  assert.ok(m.scroll <= 0, 'no horizontal scroll');
  await page.close();
});


const AUX = 'COMPLEMENTAÇÃO DO AUXÍLIO-MORADIA';
const sumCents = (data, name, category, month) => data.people.find(p => p.name === name).records
  .filter(r => (!category || r.category === category) && (!month || r.month === month)).reduce((n, r) => n + r.cents, 0);
const monthSums = (person, category) => { const sums = {}; for (const r of person.records) if (!category || r.category === category) sums[r.month] = (sums[r.month] || 0) + r.cents; return sums; };
// A first name no other deputy shares, so a question that names it finds exactly one person.
const uniqueFirst = async name => (await uniqueWord(name)) === name.split(' ')[0] ? name.split(' ')[0] : undefined;
// Two deputies picked from the published records, in published order: one whose auxílio-moradia adjustments are negative in January and never positive, and one with none at all.
let adjusted;
async function adjustmentPair(data) {
  if (adjusted) return adjusted;
  let negative, zero;
  for (const p of data.people) {
    const sums = monthSums(p, AUX), values = Object.values(sums);
    if (!negative && values.length && values.every(v => v <= 0) && sums[1] < 0 && await uniqueFirst(p.name)) negative = p;
    if (!zero && !values.length && await uniqueFirst(p.name)) zero = p;
    if (negative && zero) break;
  }
  needCase(negative && zero, 'the published data has a deputy with negative adjustments and one with none in the category');
  return adjusted = { negative, zero };
}
const pickPair = async (page, data, a, b) => {
  await page.locator('#comparacao').scrollIntoViewIfNeeded();
  await selectPerson(page, 'compare-a', String(data.people.find(p => p.name === a).id));
  await selectPerson(page, 'compare-b', String(data.people.find(p => p.name === b).id));
};

check('search category terms do not over-match', async () => {
  const page = await at(1440);
  const data = await published(page);
  const names = Object.keys(data.categories);
  const norm = v => v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const find = word => names.find(n => norm(n).includes(word));
  const category = q => page.evaluate(q => { window.Clareia.ask(q); return window.Clareia.state.category; }, q);
  for (const q of ['Quem mais gastou na cota parlamentar?', 'Quem mais gastou como deputado federal?', 'Quem mais gastou no mandato?', 'Quem mais gastou no distrito federal?', 'Quem mais gastou com apoio parlamentar?', 'Quem mais gastou com atividade parlamentar, exceto viagens?']) {
    assert.equal(await category(q), 'Todas', `"${q}" must not filter a category`);
  }
  for (const [q, word] of [['Quem mais gastou com divulgação?', 'divulga'], ['Quem mais gastou com passagens?', 'passagem'], ['Quem mais gastou com combustíveis?', 'combust'], ['Quem mais gastou com hospedagem?', 'hospedagem'], ['Quem mais gastou com telefonia?', 'telefonia'], ['Quem mais gastou com aluguel de veículos?', 'locacao'], ['Quem mais gastou com táxi?', 'taxi'], ['Quem mais gastou com escritório?', 'escritorio'], ['Quem mais gastou com auxílio-moradia?', 'moradia']]) {
    assert.equal(await category(q), find(word), `"${q}" finds the ${word} category`);
  }
  await page.close();
});

check('comparison with a zero or negative base has no percentage', async () => {
  const page = await at(1440, { search: `?categoria=${encodeURIComponent(AUX)}` });
  const data = await published(page);
  const { negative, zero } = await adjustmentPair(data), neg = negative.name, nil = zero.name, negName = neg.split(' ')[0], nilName = nil.split(' ')[0];
  const tiririca = sumCents(data, neg, AUX), acacio = sumCents(data, nil, AUX);
  assert.ok(tiririca < 0 && acacio === 0, 'the published data has a negative and a zero total in the category');
  const diff = Math.abs(tiririca - acacio);
  await pickPair(page, data, neg, nil);
  let center = clean(await page.locator('.compare-summary').innerText());
  assert.ok(!center.includes('%'), `no percent when the base is zero: ${center}`);
  assert.ok(center.includes(clean(brlCompact(diff))), `difference ${brlCompact(diff)} in: ${center}`);
  assert.ok(center.includes(`a menos para ${negName} do que para ${nilName}`), `direction a < b: ${center}`);
  await page.locator('[data-p=swap]').click();
  center = clean(await page.locator('.compare-summary').innerText());
  assert.ok(!center.includes('%'), `no percent after swap (base is negative): ${center}`);
  assert.ok(center.includes(clean(brlCompact(diff))), `difference after swap: ${center}`);
  assert.ok(center.includes(`a mais para ${nilName} do que para ${negName}`), `direction a > b after swap: ${center}`);
  await page.locator('[data-p=compare-evidence]').click();
  await page.waitForSelector('#detail[open]');
  let result = clean(await page.locator('#detail .calculation-result').innerText());
  assert.ok(!result.includes('%') && result.includes(clean(brl(diff))), `evidence result: ${result}`);
  await page.keyboard.press('Escape');
  for (const [q, direction] of [[`Compare ${negName} e ${nilName} com auxílio-moradia`, 'menos'], [`Compare ${nilName} e ${negName} com auxílio-moradia`, 'mais']]) {
    await page.evaluate(q => window.Clareia.ask(q, false), q);
    const summary = clean(await page.locator('.answer-summary').innerText());
    assert.ok(!summary.includes('%') && !/100/.test(summary), `answer without percent: ${summary}`);
    assert.ok(summary.includes(clean(brl(diff))), `answer shows the difference: ${summary}`);
    assert.ok(new RegExp(`\\b${direction}\\b`).test(summary), `answer direction "${direction}": ${summary}`);
    await page.locator('[data-action=answer-evidence]').click();
    await page.waitForSelector('#detail[open]');
    result = clean(await page.locator('#detail .calculation-result').innerText());
    assert.ok(!result.includes('%') && result.includes(clean(brl(diff))), `answer evidence result: ${result}`);
    await page.keyboard.press('Escape');
  }
  await page.close();
});

check('comparison with a positive base keeps its percentage', async () => {
  const page = await at(1440);
  const data = await published(page);
  const [first, second] = (await rankedIds(page)).slice(0, 2).map(id => data.byId.get(id));
  const a = sumCents(data, first.name), b = sumCents(data, second.name);
  assert.ok(b > 0 && a > b, 'the two leaders have positive totals, the first larger');
  await pickPair(page, data, first.name, second.name);
  const expected = (Math.abs(a - b) / b * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const center = clean(await page.locator('.compare-summary').innerText());
  assert.ok(center.includes(`${expected}%`) && center.includes(`a mais para ${first.name.split(' ')[0]}`), `${expected}% in: ${center}`);
  const toggle = page.getByRole('button', {name:/Alternar formato da comparação/});
  const reading = page.locator('[data-compare-reading]:visible strong');
  const times = `${(a/b).toFixed(2).replace('.', ',')}×`;
  await toggle.hover();
  assert.equal(await reading.innerText(), `${expected}%`);
  await page.locator('[data-compare-reading="ratio"]:visible').waitFor({timeout:4200});
  assert.equal(await reading.innerText(), times);
  await page.locator('[data-compare-reading="amount"]:visible').waitFor({timeout:4200});
  assert.equal(clean(await reading.innerText()), clean(brl(Math.abs(a-b))));
  await page.mouse.move(0, 0);
  await toggle.click();
  assert.equal(await reading.innerText(), `${expected}%`);
  await page.keyboard.press('Enter');
  assert.equal(await reading.innerText(), times);
  await page.locator('[data-p=swap]').click();
  assert.equal(await reading.innerText(), times);
  await toggle.click();
  assert.equal(clean(await reading.innerText()), clean(brl(Math.abs(a-b))));
  await page.close();
});

// The label of the month range: a heading for one or two months, otherwise the slider's output.
const rangeLabel = async page => clean(await page.locator((await page.locator('#despesas output').count()) ? '#despesas output' : '#despesas .range-heading h3').innerText());

check('month click scopes every label to the selected month', async () => {
  const page = await at(1440);
  const data = await published(page), year = data.year;
  const jan = data.people.reduce((n, p) => n + (monthSums(p)[1] || 0), 0), whole = await page.evaluate(() => window.Clareia.span().replace(/ \d+$/, ''));
  await page.locator('#despesas [data-p-month="1"]').click();
  const section = clean(await page.locator('#despesas').innerText());
  assert.ok(!/Jan–Jan/.test(section), 'no "Jan–Jan"');
  assert.ok(!section.includes(whole), `full period next to January-only data: ${section.match(new RegExp(`.{30}${whole}.{10}`))}`);
  assert.equal(await rangeLabel(page), data.months.length < 3 ? `Por mês · Jan ${year}` : 'Jan → Jan');
  assert.equal(clean(await page.locator('.donut-hole span').innerText()), `Jan ${year}`);
  assert.equal(clean(await page.locator('.donut-hole strong').innerText()), clean(brlCompact(jan)), 'donut total is January only');
  await page.locator('#despesas .donut-caption [data-p=spend-evidence]').click();
  await recordsShown(page);
  const note = clean(await page.locator('#detail .records-note').first().innerText());
  assert.ok(note.includes(`Jan ${year}`) && !note.includes(whole), `dialog scope: ${note}`);
  assert.equal(clean(await page.locator('#detail .calculation-result').innerText()).split(' Soma')[0], clean(brl(jan)), 'dialog total is January only');
  await page.keyboard.press('Escape');
  await page.locator('.metric-toggle [data-metric=mensal]').click();
  await page.locator('#scope-chip [data-action=reset]').click();
  assert.equal(await rangeLabel(page), data.months.length < 3 ? `Por mês · ${whole} ${year}` : whole.replace('–', ' → '), 'Limpar resets the month');
  assert.equal(await page.locator('.p-mini-bars button.included').count(), data.months.length, 'every month included again');
  await page.close();
});

check('monthly chart with negative values uses a true axis', async () => {
  const page = await at(1440, { search: `?categoria=${encodeURIComponent(AUX)}` });
  const data = await published(page);
  const { negative, zero } = await adjustmentPair(data);
  await pickPair(page, data, negative.name, zero.name);
  const lo = Math.min(...Object.values(monthSums(negative, AUX)));
  assert.ok(sumCents(data, negative.name, AUX, 1) < 0 && sumCents(data, zero.name, AUX, 1) === 0, 'January: negative and zero');
  const chart = await page.evaluate(() => {
    const svg = document.querySelector('.linked-lines');
    return {
      ticks: [...svg.querySelectorAll('.y-tick')].map(t => t.textContent.replace(/\s+/g, ' ').trim()),
      points: [...svg.querySelectorAll('.chart-point')].map(g => ({ label: g.getAttribute('aria-label'), cy: +g.dataset.cy })),
    };
  });
  assert.deepEqual([...chart.ticks].sort(), [lo, lo / 2, 0].map(v => clean(brlCompact(v))).sort(), `tick labels are true values: ${chart.ticks}`);
  assert.ok(chart.points.every(p => Number.isFinite(p.cy) && p.cy > 0 && p.cy < 255), `points inside the plot: ${JSON.stringify(chart.points)}`);
  const y = who => chart.points.find(p => p.label.startsWith(who) && p.label.includes('Jan')).cy;
  assert.ok(y(negative.name) > y(zero.name), 'the negative value is drawn below zero');
  await page.close();
});

check('shared link keeps metric, tab and category', async () => {
  const cat = 'TELEFONIA';
  const page = await at(1440, { search: `?q=${encodeURIComponent('Quem mais gastou?')}&metrica=mensal&aba=menos&categoria=${encodeURIComponent(cat)}` });
  const state = await page.evaluate(() => ({ metric: window.Clareia.state.metric, tab: window.Clareia.state.tab, category: window.Clareia.state.category, search: location.search }));
  assert.deepEqual([state.metric, state.tab, state.category], ['mensal', 'menos', cat], 'state follows the shared link');
  const params = new URLSearchParams(state.search);
  assert.deepEqual([params.get('metrica'), params.get('aba'), params.get('categoria')], ['mensal', 'menos', cat], 'URL keeps the parameters');
  assert.equal(await text(page.locator('.metric-toggle [aria-pressed=true]')), 'Por mês');
  await page.close();
});

check('map explanation lists its rows and coverage text is accurate', async () => {
  const page = await at(1440);
  const data = await published(page);
  await page.locator('[data-p=map-evidence]').click();
  await page.waitForSelector('#detail[open]');
  const rows = await page.locator('#detail table tbody tr').evaluateAll(trs => trs.map(tr => [...tr.children].map(td => td.textContent.replace(/\s+/g, ' ').trim())));
  const byUf = {};
  const officeIds = new Set(data.summary.people.filter(inOffice).map(q => q.id)), ufOf = new Map(data.index.people.map(p => [p.id, p.uf]));
  for (const id of officeIds) if (ufOf.get(id)) { byUf[ufOf.get(id)] ||= { n: 0, cents: 0 }; byUf[ufOf.get(id)].n++; }
  for (const p of data.people.filter(p => p.uf)) { byUf[p.uf].cents += p.records.reduce((n, r) => n + r.cents, 0); }
  assert.equal(rows.length, Object.keys(byUf).length, `one row per UF with deputies: ${JSON.stringify(rows)}`);
  for (const [uf, v] of Object.entries(byUf)) {
    const row = rows.find(r => r[0].includes(uf));
    assert.ok(row, `row for ${uf}`);
    assert.deepEqual([row[1], row[2]], [String(v.n), clean(brl(v.cents))], `${uf} profiles and exact value`);
  }
  await page.keyboard.press('Escape');
  await page.locator('[data-p=coverage]').click();
  await page.waitForSelector('#detail[open]');
  const coverage = clean(await page.locator('#detail-body').innerText());
  assert.ok(!/\bUF\b|partido/i.test(coverage), `coverage says UF or partido are not collected: ${coverage}`);
  await page.close();
});

check('map explanation shows how to calculate the average', async () => {
  const cents = s => /^−?R\$ [\d.]+,\d{2}$/.test(s) ? Number(s.replace(/[^\d−]/g, '').replace('−', '-')) : NaN;
  for (const width of [390, 1440]) {
    const page = await at(width);
    await openMobileSections(page, 'atlas');
    await page.locator('[data-p=map-metric][data-value=average]').click();
    await page.locator('[data-p=map-evidence]').click();
    const dialog = page.locator('#detail[open]');
    const table = dialog.locator('.table-scroll > table');
    assert.deepEqual(await table.locator('thead th').allInnerTexts(), ['UF', 'Soma', 'Comparáveis', 'Valor']);
    const rows = await table.locator('tbody tr').evaluateAll(trs => trs.map(tr => [...tr.cells].map(td => td.textContent.replace(/\s+/g, ' ').trim())));
    assert.ok(rows.some(row => Number(row[2]) > 0), 'at least one average can be calculated');
    for (const [uf, sum, count, value] of rows) {
      assert.match(count, /^\d+$/, `${uf} comparable count`);
      if (Number(count) === 0) assert.deepEqual([sum, value], ['Não informado', 'Não informado'], uf);
      else assert.ok(Math.abs(cents(value) - Math.round(cents(sum) / Number(count))) <= 1, `${uf}: ${value} = ${sum} ÷ ${count}`);
    }
    await page.evaluate(() => document.fonts.ready);
    for (const container of [dialog.locator('#detail-body'), dialog.locator('.table-scroll')]) {
      assert.ok(await container.evaluate(el => el.scrollWidth <= el.clientWidth), `dialog and table fit at ${width}px`);
    }
    await page.close();
  }
});

check('chart hit areas do not loop the resize observer', async () => {
  const counters = () => {
    window.__ro = { made: 0, observe: 0, writes: 0 };
    const Native = window.ResizeObserver;
    window.ResizeObserver = class extends Native {
      constructor(callback) { window.__ro.made++; super(callback); }
      observe(...args) { window.__ro.observe++; return super.observe(...args); }
    };
    const set = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) { if (this.classList && this.classList.contains('chart-hit')) window.__ro.writes++; return set.call(this, name, value); };
  };
  const page = await at(1440, { init: counters });
  const read = () => page.evaluate(() => ({ ...window.__ro }));
  await page.waitForTimeout(1200);
  const first = await read();
  await page.waitForTimeout(1500);
  assert.deepEqual(await read(), first, 'idle: no new observers or writes');
  assert.ok(first.made <= 1, `observers created: ${first.made}`);
  const data = await published(page);
  const [a, b] = await sampleIds(page, 4);
  await pickPair(page, data, data.byId.get(a).name, data.byId.get(b).name);
  await page.waitForTimeout(500);
  const second = await read();
  await page.waitForTimeout(1500);
  assert.deepEqual(await read(), second, 'idle after changing the pair');
  assert.ok(second.made <= 1, `still one observer: ${second.made}`);
  await page.close();
});

// Makes the given deputies look like people the Câmara never confirmed in office: no records, no exercise, no totals.
const withoutExercise = ids => async page => {
  const gone = new Set(ids);
  await page.route('**/summary.json', async route => {
    const res = await route.fetch(), s = await res.json();
    s.coverageId ||= 'c';
    for (const q of s.people) if (gone.has(q.id)) { for (const m of q.months) Object.assign(m, { exercise: 'unknown', cents: 0, records: 0, held: false }); Object.assign(q, { cents: 0, records: 0, categories: [] }); }
    await route.fulfill({ response: res, json: s });
  });
  await page.route('**/fornecedores.json', async route => { const res = await route.fetch(), f = await res.json(); for (const id of gone) f.people[id] = []; await route.fulfill({ response: res, json: f }); });
  await page.route('**/deputados/*/despesas.json', route => gone.has(Number(route.request().url().match(/deputados\/(\d+)\//)[1])) ? route.fulfill({ status: 404, body: '' }) : route.continue());
};

check('Explorar a state with one deputy keeps a valid pair', async () => {
  const data = await published();
  const byUf = {};
  for (const p of data.people.filter(p => p.uf)) (byUf[p.uf] ||= []).push(p.id);
  const [solo, members] = Object.entries(byUf).sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0]))[0];
  const page = await at(1440, { before: withoutExercise(members.slice(1)) });
  await page.locator('#map-select').selectOption(solo);
  await page.locator('[data-p=apply-state]').click();
  const [a, b] = await page.evaluate(() => [document.querySelector('#compare-a').value, document.querySelector('#compare-b').value]);
  assert.notEqual(a, b, `the comparison compares ${a} with itself`);
  await page.close();
});

check('closing a dialog opened from the category panel returns focus', async () => {
  const page = await at(1440);
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  await page.locator('.donut-legend [data-p-highlight]').first().click();
  await page.locator('[data-p-drill]').click();
  await page.waitForSelector('#detail[open]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('[data-p-drill]'))), true, 'focus back on "Ver fornecedores"');
  await page.locator('.supplier-list [data-p-supplier]').first().click();
  await page.waitForSelector('#detail[open]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('.supplier-list [data-p-supplier]'))), true, 'focus back on the supplier row');
  await page.close();
});

check('saving by keyboard keeps focus in the same section', async () => {
  const page = await at(1440);
  for (const section of ['#comparacao', '#pessoas']) {
    const button = page.locator(`${section} [data-p-follow]`).last();
    const id = await button.getAttribute('data-p-follow');
    await button.focus();
    await page.keyboard.press('Enter');
    const where = await page.evaluate(() => ({ section: document.activeElement.closest('section')?.id, id: document.activeElement.dataset.pFollow }));
    assert.deepEqual(where, { section: section.slice(1), id }, `focus after saving from ${section}`);
  }
  await page.close();
});

check('Visão inicial keeps focus', async () => {
  const page = await at(1440);
  await page.locator('[data-p-uf=SP]').click();
  await page.locator('[data-p=map-reset]').click();
  assert.equal(await page.evaluate(() => document.activeElement.dataset.p), 'map-reset');
  await page.close();
});

check('external text is escaped once', async () => {
  const page = await at(1440, { reducedMotion: 'reduce' });
  const fragment = 'Aaaverifyui';
  const name = `${fragment}<b>probe-deputy</b>&'" <u data-xss=deputy>name</u>`;
  const supplier = `Supplier & '" <b>probe-supplier</b> <u data-xss=supplier>label</u>`;
  const category = `CATEGORY & '" <b>probe-category</b> <u data-xss=category>label</u>`;
  const { id, uf, indexUrl, recordsUrl, sourceCategory, sourceSupplier } = await page.evaluate(() => {
    const C = window.Clareia, D = window.ClareiaData;
    const [p] = C.byTotal();
    const cell = [...p.cells].sort((a, b) => b.amount - a.amount).find(r => r.supplier);
    return { id: p.id, uf: p.uf, indexUrl: `${D.base}/index.json`, recordsUrl: D.recordsUrl(p.officialId), sourceCategory: cell.category, sourceSupplier: cell.supplier };
  });
  // The hero's example questions are rendered only during the initial layout.
  await page.route(base + indexUrl, async route => {
    const response = await route.fetch(), json = await response.json();
    json.people.find(p => String(p.id) === id).name = name;
    await route.fulfill({ response, json });
  });
  await page.route(base + recordsUrl, async route => {
    const response = await route.fetch(), json = await response.json();
    for (const r of json) {
      if (r.category !== sourceCategory) continue;
      r.category = category;
      if ((r.supplierLabel ?? r.supplier) === sourceSupplier) r.supplierLabel = supplier;
    }
    await route.fulfill({ response, json });
  });
  await page.reload();
  await page.waitForSelector('.full-portal');
  const shown = await page.evaluate(({ id, category, supplier, sourceCategory, sourceSupplier }) => {
    const C = window.Clareia, D = window.ClareiaData;
    C.person(id).party = 'PX<u data-xss=party>';
    D.categories[D.categories.indexOf(sourceCategory)] = category;
    for (const person of C.all()) for (const r of person.cells) {
      if (r.category !== sourceCategory) continue;
      r.category = category;
      if (r.supplier === sourceSupplier) r.supplier = supplier;
    }
    C.refresh();
    return D.label(category);
  }, { id, category, supplier, sourceCategory, sourceSupplier });
  const inspect = async (step, ...fields) => {
    assert.equal(await page.locator('u[data-xss]').count(), 0, `markup injected at ${step}`);
    assert.equal(await page.locator('b').filter({ hasText: /^probe-(deputy|supplier|category)$/ }).count(), 0, `bold markup injected at ${step}`);
    const body = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('dialog')].map(d => d.innerText).join('\n'));
    assert.doesNotMatch(body, /&amp;|&#39;|&lt;|&gt;|&quot;/, `double escaping at ${step}`);
    for (const [field, literal, occurrences = 1] of fields) {
      assert.equal((await text(field)).split(literal).length - 1, occurrences, `${literal} renders literally ${occurrences} time(s) at ${step}`);
    }
  };
  const dialog = page.locator('#detail[open]');
  const close = () => page.evaluate(() => window.Clareia.closeDialog());
  const bar = page.locator('.bar-row').first();
  await inspect('ranking bars', [bar.locator('.bar-name'), name]);
  assert.equal(await bar.getAttribute('data-id'), id);
  assert.ok((await bar.getAttribute('aria-label')).startsWith(name + ', '), 'ranking aria-label preserves the name');
  const chartTitle = page.locator(`.linked-lines [data-id="${id}"] title`).first();
  assert.ok((await chartTitle.textContent()).startsWith(name + ' · '), 'chart title preserves the name');

  await page.locator('#query').focus();
  const example = page.locator('#search-examples:not([hidden]) button').first();
  const firstName = name.split(' ')[0];
  await inspect('example questions', [example, firstName]);
  assert.equal(await example.getAttribute('data-question'), await text(example));
  const filters = await page.locator('.person-filter').all();
  assert.ok(filters.length >= 3, 'comparison and timeline typeaheads are present');
  for (const filter of filters) {
    await filter.fill(fragment);
    const options = page.locator(`.person-options[id="${await filter.getAttribute('aria-controls')}"]:not([hidden])`);
    const option = options.locator('[role=option]');
    await inspect(await filter.getAttribute('id'), [option, name]);
    assert.equal(await option.getAttribute('data-value'), id);
  }
  await page.locator('#roster-query').fill(fragment);
  const card = page.locator('#directory-grid .directory-card');
  await inspect('directory search', [card.locator('h3'), name]);
  assert.equal(await card.locator('[data-p-follow]').getAttribute('aria-label'), `Acompanhar ${name}`);

  await bar.click();
  await inspect('ranking evidence', [dialog.locator('.evidence-step').first(), name]);
  await close();
  await page.locator(`.portrait-button[data-id="${id}"]`).click();
  const profileCategory = dialog.locator('.category-row').filter({ hasText: 'probe-category' });
  await inspect('profile', [dialog.locator('.profile-head h3'), name], [profileCategory.locator('.category-head'), shown], [profileCategory.locator('.source-name'), category]);
  await dialog.locator('[data-action=records]').click();
  const row = dialog.locator('.record-row').filter({ hasText: 'probe-supplier' }).first();
  await row.waitFor();
  await inspect('records list', [dialog.locator('caption'), name], [row.locator('.record-supplier'), supplier], [row.locator('.record-meta'), shown]);
  const recordButton = row.locator('button');
  assert.equal(await recordButton.getAttribute('aria-label'), `Conferir registro de ${supplier}: ${await text(row.locator('.record-when small'))}`);
  await recordButton.click();
  await inspect('record detail', [dialog.locator('h3'), supplier], [dialog.locator('.records-note'), name], [dialog.locator('.context').filter({ hasText: 'probe-category' }), category]);
  await close();

  await page.evaluate(category => {
    const C = window.Clareia;
    C.state.category = category;
    C.refresh();
  }, category);
  await page.locator(`[data-p-uf="${uf}"]`).click();
  const mapPerson = page.locator(`#atlas-detail [data-action=profile][data-id="${id}"]`);
  await inspect('map panel', [mapPerson.locator('b'), name], [page.locator('.map-metrics p'), shown]);
  assert.equal(await page.locator(`#atlas-detail [data-p-follow="${id}"]`).getAttribute('aria-label'), `Acompanhar ${name}`);
  await page.locator('[data-p=map-evidence]').click();
  await inspect('map evidence', [dialog.locator('.records-note'), shown]);
  await close();

  const legend = page.locator('.donut-legend button:not(:disabled)');
  assert.equal(await legend.getAttribute('data-p-highlight'), category);
  assert.equal(await legend.getAttribute('data-label'), shown);
  await legend.click();
  const drill = page.locator('#despesas [data-p-drill]');
  assert.equal(await drill.getAttribute('data-p-drill'), category);
  await drill.click();
  const supplierRow = dialog.locator('[data-p-supplier]').filter({ hasText: 'probe-supplier' });
  await inspect('supplier dialog', [supplierRow, supplier], [dialog.locator('.records-note').first(), shown, 2], [dialog.locator('.records-note').nth(1), category]);
  assert.equal(await supplierRow.getAttribute('data-p-supplier'), supplier);
  assert.equal(await supplierRow.getAttribute('data-category'), category);
  await page.close();
});

check('quota labels use one term', async () => {
  const page = await at(1440);
  const body = await page.locator('body').innerText();
  assert.doesNotMatch(body, /cota no recorte|categoria global/i);
  assert.match(await text(page.locator('#atlas')), /Todas as categorias./);
  await page.close();
});

// Stubs the published files the page fetches, so coverage and values the real data lacks can be tested.
// Expected values are always read back from the same stubbed JSON, independently of the page code.
const stub = ({ months, records } = {}) => async page => {
  const manifest = await (await page.request.get(`${base}/manifest.json`)).json();
  const index = await (await page.request.get(`${base}/${manifest.base}/index.json`)).json();
  await page.route('**/index.json', async route => {
    if (/\/(?:votacoes|senadores|share)\/index\.json(?:$|\?)/.test(route.request().url())) return route.fallback();
    const json = await (await route.fetch()).json();
    if (months) json.scope.months = months;
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(json) });
  });
  await page.route('**/deputados/*/despesas.json', async route => {
    let out = await (await route.fetch()).json();
    const id = Number(route.request().url().match(/deputados\/(\d+)\//)[1]);
    if (months) out = months.flatMap((m, k) => out.filter(r => r.month === (k % 2) + 1).map(r => ({ ...r, id: `${r.id}-stub${m}`, month: m, date: r.date && r.date.replace(/^(\d{4})-\d{2}/, `$1-${String(m).padStart(2, '0')}`) })));
    if (records) out = records(out, index.people.find(p => p.id === id));
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
  });
  // The page reads totals from the summary files, so they are regrouped from the same stubbed records.
  if (!months && !records) return;
  const shaped = (async () => {
    const out = {};
    const ids = index.scope.ids;
    for (let i = 0; i < ids.length; i += 32) {
      await Promise.all(ids.slice(i, i + 32).map(async id => {
        const res = await page.request.get(`${base}/${manifest.base}/deputados/${id}/despesas.json`);
        let rows = res.ok() ? await res.json() : [];
        if (months) rows = months.flatMap((m, k) => rows.filter(r => r.month === (k % 2) + 1).map(r => ({ ...r, month: m })));
        if (records) rows = records(rows, index.people.find(p => p.id === id));
        out[id] = rows;
      }));
    }
    return out;
  })();
  await page.route('**/fornecedores.json', async route => {
    const res = await route.fetch(), f = await res.json(), rows = await shaped, cells = {};
    for (const [id, list] of Object.entries(rows)) {
      const groups = new Map();
      for (const r of list) { const k = [r.month, f.categories.indexOf(r.category), f.suppliers.indexOf(r.supplierLabel ?? r.supplier)].join(':'), g = groups.get(k) || [r.month, f.categories.indexOf(r.category), f.suppliers.indexOf(r.supplierLabel ?? r.supplier), 0, 0]; g[3] += r.cents; g[4]++; groups.set(k, g); }
      cells[id] = [...groups.values()];
    }
    f.people = cells;
    await route.fulfill({ response: res, json: f });
  });
  await page.route('**/summary.json', async route => {
    const res = await route.fetch(), s = await res.json(), rows = await shaped;
    for (const p of s.people) {
      const list = rows[p.id] || [];
      p.cents = list.reduce((n, r) => n + r.cents, 0); p.records = list.length;
      // The page sums each category from these totals, so they are regrouped from the same stubbed records.
      p.categories = p.categories.map(c => { const rs = list.filter(r => r.category === c.category); return { ...c, cents: rs.reduce((n, r) => n + r.cents, 0), records: rs.length }; }).filter(c => c.records);
    }
    await route.fulfill({ response: res, json: s });
  });
};
// The published people as the stubbed files above reshape them: the same transformation, applied to the records read from the real files.
const reshaped = async ({ months, records }) => {
  const data = await published();
  return { ...data, people: data.people.map(p => {
    let rows = p.records;
    if (months) rows = months.flatMap((m, k) => rows.filter(r => r.month === (k % 2) + 1).map(r => ({ ...r, month: m })));
    if (records) rows = records(rows, data.index.people.find(q => q.id === p.id));
    return { ...p, records: rows };
  }) };
};
const FULL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MON = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const sumOf = (person, category) => person.records.filter(r => !category || r.category === category).reduce((n, r) => n + r.cents, 0);
// Who the page ranks: in office, no month held for review, and at least the minimum months of exercise, as the published summary declares them.
const comparableIds = data => {
  const min = Math.min(6, data.months.length), ids = new Set();
  for (const q of data.summary.people) {
    if (inOffice(q) && !q.months.some(m => m.held) && !q.months.some(reviewOutside) && exercisedMonths(q) >= min) ids.add(q.id);
  }
  return ids;
};
const fullExerciseIds = data => new Set(data.summary.people.filter(p =>
  p.months?.length && data.months.every(month => p.months.some(m => m.month === month && m.exercise === 'full' && !m.exerciseReview))
).map(p => p.id));
const rankNames = (data, { category, ascending, uf }) => {
  if (ascending) {
    const full = fullExerciseIds(data);
    const idsInUF = uf ? new Set(data.index.people.filter(p => p.uf === uf).map(p => p.id)) : null;
    return data.summary.people.filter(p => p.comparable && full.has(p.id) && (!idsInUF || idsInUF.has(p.id)))
      .map(p => ({ name: p.name, cents: category ? p.categories.find(c => c.category === category)?.cents ?? 0 : p.cents }))
      .sort((a, b) => a.cents - b.cents || a.name.localeCompare(b.name, 'pt-BR'));
  }
  const comparable = comparableIds(data);
  return data.people.filter(p => comparable.has(p.id) && (!uf || p.uf === uf)).map(p => ({ name: p.name, cents: sumOf(p, category) }))
    .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name, 'pt-BR'));
};

for (const width of [1440, 390]) check(`Menos gastos requires confirmed full exercise (${width})`, async () => {
  const data = await published();
  const full = fullExerciseIds(data), comparable = data.summary.people.filter(p => p.comparable);
  const eligible = new Set(comparable.filter(p => full.has(p.id)).map(p => String(p.id)));
  const excluded = comparable.length - eligible.size;
  const count = excluded === 0 ? 'Nenhum deputado ficou de fora.' : excluded === 1 ? '1 deputado ficou de fora.' : `${excluded} deputados ficaram de fora.`;
  const page = await at(width, { search: '?aba=menos' });
  for (const metric of ['total', 'mensal']) {
    await page.locator(`#rankings .metric-toggle [data-metric=${metric}]`).click();
    assert.equal(await page.locator(`#rankings .metric-toggle [data-metric=${metric}]`).getAttribute('aria-pressed'), 'true');
    const note = page.locator('.menos-rule');
    assert.ok(await note.isVisible());
    const message = await text(note);
    assert.match(message, /todos os meses do período/);
    assert.equal(message.split('. ').at(-1), count);
    const cards = await page.locator('#rankings .rank-card').evaluateAll(els => els.map(el => el.dataset.person));
    assert.equal(cards.length, Math.min(3, eligible.size));
    for (const id of cards) assert.ok(eligible.has(id), `deputy ${id} has confirmed full exercise`);
    if (!eligible.size) assert.ok(await page.locator('#rankings .empty-state').isVisible());
  }
  await page.close();
});

for (const [title, query, expected] of [
  ['question implies the category', '?q=Quem mais gastou com passagens?', { category: 'PASSAGEM AÉREA - SIGEPA', ascending: false }],
  ['question implies the low-spenders tab', '?q=Quem gastou menos?', { category: undefined, ascending: true }],
  ['URL params override what the question implies', '?q=Quem mais gastou com passagens?&categoria=TELEFONIA&aba=menos', { category: 'TELEFONIA', ascending: true }],
]) {
  check(`shared link decides the final state before the answer: ${title}`, async () => {
    const page = await at(1440, { search: query });
    const data = await published(page);
    const rank = rankNames(data, expected).slice(0, 3);
    const state = await page.evaluate(() => ({ category: window.Clareia.state.category, tab: window.Clareia.state.tab }));
    assert.equal(state.category, expected.category || 'Todas', 'category');
    assert.equal(state.tab, expected.ascending ? 'menos' : 'gastos', 'tab');
    assert.deepEqual(await page.locator('.answer-row b').allInnerTexts(), rank.map(r => r.name), 'answer order');
    assert.deepEqual((await page.locator('.answer-row strong').allInnerTexts()).map(clean), rank.map(r => clean(brl(r.cents))), 'answer values');
    assert.deepEqual(await page.locator('.rank-card .person-name').allInnerTexts(), rank.map(r => r.name), 'cards show the same slice');
    if (rank.length) {
      const summary = clean(await page.locator('.answer-summary').innerText());
      if (expected.ascending) assert.ok(!/lidera/.test(summary) && summary.includes(rank[0].name), `low-spenders summary: ${summary}`);
      else assert.equal(summary, `${rank[0].name} lidera este recorte.`);
    }
    await page.close();
  });
}

check('map with net-negative totals shades by the largest positive value and strips the currency from negative tiles', async () => {
  const negateSP = (recs, meta) => meta.uf === 'SP' ? recs.map(r => ({ ...r, cents: -Math.abs(r.cents) })) : recs;
  const page = await at(1440, { before: stub({ records: negateSP }) });
  const data = await reshaped({ records: negateSP });
  const byUf = {};
  for (const p of data.people.filter(p => p.uf)) byUf[p.uf] = (byUf[p.uf] || 0) + sumOf(p);
  assert.ok(byUf.SP < 0 && Object.values(byUf).some(v => v > 0), 'stub gives SP a negative net total and another UF a positive one');
  const max = Math.max(1, ...Object.values(byUf).filter(v => v > 0));
  for (const [uf, cents] of Object.entries(byUf)) {
    const tile = await page.locator(`[data-p-uf="${uf}"]`).evaluate(g => ({ style: g.querySelectorAll('path')[1].getAttribute('style'), value: g.querySelector('.tile-value')?.textContent }));
    if (cents < 0) assert.ok(!/fill-opacity/.test(tile.style || ''), `${uf} negative tile has no intensity: ${tile.style}`);
    else {
      const opacity = Number(/fill-opacity:\s*([\d.]+)/.exec(tile.style)?.[1]);
      assert.ok(Math.abs(opacity - (0.2 + 0.8 * cents / max)) < 1e-6, `${uf} fill-opacity ${opacity} for ${cents}`);
    }
    const expected = tileText(cents);
    assert.equal(clean(tile.value), expected, `${uf} tile value`);
  }
  await page.close();
});

check('spending footnote follows the month slider', async () => {
  const { year } = await published();
  const page = await at(1440, { before: stub({ months: [1, 2, 3] }) });
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  const note = () => page.locator('.spend-details > .p-small').last().innerText().then(clean);
  assert.ok((await note()).includes(`Jan–Mar ${year}`), await note());
  await page.locator('#spend-range').evaluate(el => { el.value = 2; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const after = await note();
  assert.ok(after.includes(`Jan–Fev ${year}`) && !after.includes('Jan–Mar'), `footnote after dragging to Fev: ${after}`);
  await page.close();
});

check('disabled legend rows never preview R$ 0,00', async () => {
  const page = await at(1440, { search: `?categoria=${encodeURIComponent('TELEFONIA')}` });
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  const before = clean(await page.locator('.donut-readout').innerText());
  assert.ok(await page.locator('.donut-legend [data-p-highlight]:disabled').count() > 0, 'some rows are outside the filter');
  await page.locator('.donut-legend [data-p-highlight]:disabled').first().evaluate(el => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })));
  const after = clean(await page.locator('.donut-readout').innerText());
  assert.ok(!after.includes('R$ 0,00') && !after.includes('R$\u00a00,00'), `readout previews a disabled row: ${after}`);
  assert.equal(after, before, 'readout unchanged');
  await page.close();
});

check('one full name in a comparison does not pull in namesakes', async () => {
  const page = await at(1440);
  const name = await page.evaluate(() => {
    const words = n => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const people = window.Clareia.all().map(p => ({ name: p.name, w: words(p.name) }));
    const a = people.find(p => p.w.length > 1 && people.some(q => q !== p && q.w.some(w => p.w.includes(w))) && !people.some(q => q !== p && p.w.every(w => q.w.includes(w))));
    return a && a.name;
  });
  assert.ok(name, 'a deputy who shares a name word with someone else');
  await page.evaluate(q => window.Clareia.ask(q, false), `${name} gastou mais que?`);
  const answer = clean(await page.locator('#answer-slot').innerText());
  assert.match(answer, /Qual é o outro representante/, `asks for the second name: ${answer}`);
  await page.close();
});

check('unanswerable question clears filters, says so, and resets portal state', async () => {
  const page = await at(1440, { search: `?categoria=${encodeURIComponent('TELEFONIA')}` });
  await page.locator('[data-p-uf="SP"]').click();
  assert.ok(!(await text(page.locator('#atlas-detail'))).includes('Escolha um estado'), 'state selected on the map');
  await page.evaluate(() => window.Clareia.ask('Quem votou na reforma?', false));
  const message = clean(await page.locator('.answer-message p').innerText());
  assert.match(message, /filtros.*limpos/i, `message says filters were cleared: ${message}`);
  assert.ok((await text(page.locator('#atlas-detail'))).includes('Escolha um estado'), 'map selection reset with the filters');
  assert.equal(await page.evaluate(() => window.Clareia.state.category), 'Todas');
  await page.evaluate(() => window.Clareia.ask('Quem votou na reforma?', false));
  assert.doesNotMatch(clean(await page.locator('.answer-message p').innerText()), /limpos/i, 'nothing to clear, nothing claimed');
  await page.close();
});

check('charts and sliders follow a coverage that does not start in January', async () => {
  const { year } = await published();
  const months = [2, 3, 4];
  const page = await at(1440, { before: stub({ months }) });
  const data = await reshaped({ months });
  const top = [...data.people].sort((a, b) => sumOf(b) - sumOf(a)).slice(0, 2);
  const names = months.map(m => MON[m - 1]);
  assert.equal(await page.locator('#despesas output').innerText().then(clean), `${names[0]} → ${names.at(-1)}`, 'spending slider label');
  assert.equal(await page.locator('#spend-range').getAttribute('aria-valuetext'), `${FULL[months[0] - 1]} a ${FULL[months.at(-1) - 1]} de ${year}`, 'spending aria-valuetext');
  assert.deepEqual(await page.locator('.month-markers span').allInnerTexts(), names, 'month markers');
  assert.deepEqual(await page.locator('.p-mini-bars small').allInnerTexts(), names, 'mini bars');
  await page.locator('#despesas [data-p-month="3"]').click();
  assert.equal(await page.locator('#despesas output').innerText().then(clean), `${names[0]} → ${names[1]}`, 'label after choosing a month');
  assert.equal(await page.locator('#spend-range').getAttribute('aria-valuetext'), `${FULL[months[0] - 1]} a ${FULL[months[1] - 1]} de ${year}`, 'aria-valuetext after choosing a month');
  assert.ok(clean(await page.locator('.donut-hole span').innerText()).startsWith(`${names[0]}–${names[1]}`), 'donut period');
  await page.locator('#comparacao').scrollIntoViewIfNeeded();
  const axis = await page.locator('.linked-lines .x-label').evaluateAll(els => els.map(el => el.textContent));
  assert.deepEqual(axis, names, 'chart x axis');
  const labels = await page.locator('.linked-lines .chart-point').evaluateAll(gs => gs.map(g => g.getAttribute('aria-label').replace(/\s+/g, ' ')));
  assert.equal(labels.length, 6, 'two people times three months');
  for (const p of top) for (const m of months) {
    const cents = p.records.filter(r => r.month === m).reduce((n, r) => n + r.cents, 0);
    assert.ok(labels.includes(`${p.name}, ${MON[m - 1]}: ${clean(brl(cents))}. Abrir registros`), `point ${p.name} ${MON[m - 1]} ${brl(cents)} in ${JSON.stringify(labels)}`);
  }
  assert.ok(!(await page.locator('.linked-lines').innerHTML()).match(/NaN|undefined/), 'no NaN in the chart');
  assert.equal(await page.locator('#linked-from-label').innerText(), names[0]);
  assert.equal(await page.locator('#linked-to-label').innerText(), names.at(-1));
  const min = Number(await page.locator('#linked-from').getAttribute('min'));
  await page.locator('#linked-from').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, min + 1);
  assert.equal(await page.locator('#linked-from-label').innerText(), names[1], 'label after moving the start');
  assert.ok(clean(await page.locator('.linked-chart-body .records-note').innerText()).startsWith(`${names[1]}–${names[2]} ${year}`), 'note scope');
  const expectedA = top[0].records.filter(r => r.month >= months[1]).reduce((n, r) => n + r.cents, 0);
  assert.equal(clean(await page.locator('.linked-totals strong').first().innerText()), clean(brl(expectedA)), 'total of the first person for the chosen range');
  assert.ok(!(await page.locator('.linked-lines').innerHTML()).match(/NaN|undefined/), 'no NaN after moving');
  await page.close();
  const real = await at(1440);
  const publishedMonths = (await published()).months;
  assert.ok(clean(await real.locator('.linked-chart-body .records-note').innerText()).startsWith(`${MON[publishedMonths[0] - 1]}–${MON[publishedMonths.at(-1) - 1]} ${year}`), 'the published months unchanged');
  assert.deepEqual(await real.locator('.linked-lines .x-label').evaluateAll(els => els.map(el => el.textContent)), publishedMonths.map(m => MON[m - 1]));
  await real.close();
});

check('navigating inside a dialog keeps the highlight and returns focus', async () => {
  const page = await at(1440);
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  await page.locator('.donut-legend [data-p-highlight]:not(:disabled)').first().click();
  const trigger = page.locator('.supplier-list [data-p-supplier]').first();
  const name = await trigger.getAttribute('data-p-supplier');
  await trigger.click();
  await firstEvidencePerson(page);
  await page.locator('#detail .record-row').first().click();
  await page.locator('#detail [data-action=back-to-list]').click();
  await page.locator('#detail .record-row').first().click();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  assert.equal(await page.locator('.donut-legend [aria-pressed=true]').count(), 1, 'highlight survives navigating in the dialog');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.pSupplier), name, 'focus back on the supplier row');
  await page.close();
});

check('supplier expansion, evidence links and the slider keep the highlight and focus', async () => {
  const page = await at(1440);
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  const pressed = () => page.locator('.donut-legend [aria-pressed=true]').count();
  await page.locator('.donut-legend [data-p-highlight]:not(:disabled)').first().click();
  if (await page.locator('[data-p=more-suppliers]').count()) {
    await page.locator('[data-p=more-suppliers]').click();
    assert.equal(await pressed(), 1, 'highlight kept after Mostrar mais');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#despesas .supplier-list > button')].indexOf(document.activeElement)), 8, 'focus on the first new supplier');
  }
  for (const selector of ['.donut-caption [data-p=spend-evidence]', '.spend-details > [data-p=spend-evidence]']) {
    await page.locator(selector).click();
    await page.waitForSelector('#detail[open]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#detail').open);
    assert.equal(await pressed(), 1, `highlight kept by ${selector}`);
    assert.equal(await page.evaluate(sel => document.activeElement === document.querySelector(sel), selector), true, `focus back on ${selector}`);
  }
  await page.close();
  const stubbed = await at(1440, { before: stub({ months: [1, 2, 3] }) });
  await stubbed.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  await stubbed.locator('.donut-legend [data-p-highlight]:not(:disabled)').first().click();
  await stubbed.locator('#spend-range').click();
  assert.equal(await stubbed.locator('.donut-legend [aria-pressed=true]').count(), 1, 'highlight kept while using the slider');
  await stubbed.close();
});

check('comparison breakdown bars use magnitudes', async () => {
  const page = await at(1440);
  const data = await published(page);
  const cats = await page.evaluate(() => window.ClareiaData.categories);
  const pool = (await sampleIds(page, 4)).map(id => data.byId.get(id).name), { negative, zero } = await adjustmentPair(data);
  for (const [a, b] of [[negative.name, zero.name], [pool[0], negative.name], [zero.name, pool[1]]]) {
    await pickPair(page, data, a, b);
    const vals = cats.map(c => [sumCents(data, a, c), sumCents(data, b, c)]);
    const max = Math.max(1, ...vals.flat().map(Math.abs));
    const widths = await page.locator('.compare-category').evaluateAll(rows => rows.map(r => [r.querySelector('.left-bar i').style.width, r.querySelector('.right-bar i').style.width].map(w => w === '' ? NaN : parseFloat(w))));
    const shown = vals.filter(v => v[0] || v[1]);
    assert.equal(widths.length, shown.length);
    widths.forEach(([l, r], i) => {
      assert.ok(Math.abs(l - Math.abs(shown[i][0]) / max * 100) < 1e-3, `${a} bar ${i}: ${l} vs ${shown[i][0]}`);
      assert.ok(Math.abs(r - Math.abs(shown[i][1]) / max * 100) < 1e-3, `${b} bar ${i}: ${r} vs ${shown[i][1]}`);
    });
  }
  await page.close();
});

check('chart points keep focus ring and hit areas without the stale rules', async () => {
  const page = await at(1440);
  const rules = await page.evaluate(() => [...document.styleSheets].flatMap(s => [...s.cssRules].flatMap(function walk(r) { return r.cssRules?.length ? [...r.cssRules].flatMap(walk) : [r.cssText]; })).filter(t => /chart-hit|chart-point/.test(t)));
  const stale = rules.filter(t => /r:\s*48px|stroke-width:\s*20px|pointer-events:\s*visiblePainted/.test(t) || (/\.chart-point/.test(t) && /stroke:\s*none/.test(t)));
  assert.deepEqual(stale, [], 'stale chart rules');
  await page.locator('#comparacao').scrollIntoViewIfNeeded();
  const point = page.locator('.chart-point').first();
  await point.scrollIntoViewIfNeeded();
  await point.focus();
  const info = await point.evaluate(g => {
    const hit = g.querySelector('.chart-hit'), dot = g.querySelector('.chart-dot'), box = hit.getBoundingClientRect();
    const center = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { hitStroke: getComputedStyle(hit).stroke, dotStroke: getComputedStyle(dot).strokeWidth, reachable: g.contains(center) };
  });
  assert.equal(info.hitStroke, 'none', 'no ring around the hit rectangle');
  assert.equal(info.dotStroke, '3px', 'focus ring on the dot');
  assert.equal(info.reachable, true, 'hit area is clickable');
  await page.close();
});

check('panorama numbers stay on their text lines while animating', async () => {
  const page = await at(1440);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  const tops = await page.evaluate(() => new Promise(done => {
    const sentence = document.querySelector('.p-overview-sentence'), seen = new Set(), start = performance.now();
    sentence.scrollIntoView({ block: 'end', behavior: 'instant' });
    const frame = () => {
      seen.add([...sentence.querySelectorAll('.p-stat')].map(s => { const r = s.getBoundingClientRect(), b = sentence.getBoundingClientRect(); return Math.round(r.left - b.left) + '/' + Math.round(r.top - b.top); }).join());
      if (performance.now() - start < 2500) requestAnimationFrame(frame); else done([...seen]);
    };
    frame();
  }));
  assert.equal(tops.length, 1, 'stat positions changed: ' + tops.join(' | '));
  await page.close();
});

const searchOf = async page => new URLSearchParams(await page.evaluate(() => location.search));

check('shared link with a question keeps defaults the reader chose, and short links stay short', async () => {
  const page = await at(1440, { search: `?q=${encodeURIComponent('Quem mais gastou por mês?')}` });
  assert.equal(await page.evaluate(() => window.Clareia.state.metric), 'mensal', 'the question implies monthly');
  await page.locator('.metric-toggle [data-metric=total]').click();
  const link = await page.evaluate(() => location.search);
  const params = new URLSearchParams(link);
  assert.deepEqual([params.get('metrica'), params.get('aba'), params.get('categoria')], ['total', 'gastos', 'Todas'], `explicit defaults in ${link}`);
  const reopened = await at(1440, { search: link });
  assert.deepEqual(await reopened.evaluate(() => [window.Clareia.state.metric, window.Clareia.state.tab, window.Clareia.state.category]), ['total', 'gastos', 'Todas'], 'reopened link keeps Total');
  await reopened.close();
  await page.close();
  const plain = await at(1440);
  await plain.locator('.metric-toggle [data-metric=mensal]').click();
  await plain.locator('.metric-toggle [data-metric=total]').click();
  const keys = [...(await searchOf(plain)).keys()].filter(k => k !== 'destaque');
  assert.deepEqual(keys, [], 'a link without a question carries no default parameters');
  await plain.close();
});

check('a link without uf never matches deputies who have no uf, so a question still renders the page', async () => {
  const data = await published();
  const noUf = data.summary.people.filter(q => inOffice(q) && !data.index.people.find(p => p.id === q.id).uf);
  needCase(noUf.length > 0, 'the published data has deputies in office without a uf');
  for (const search of [`?q=${encodeURIComponent('Quem mais gastou?')}`, `?q=${encodeURIComponent('Quem mais gastou?')}&uf=`]) {
    const page = await at(1440, { search });
    assert.equal(await page.evaluate(() => window.Clareia.state.uf), 'Brasil', `uf stays Brasil for ${search}`);
    assert.match(await text(page.locator('.p-overview-head span:not(.year-collecting)')), /deputados · /, 'the Panorama scope line renders');
    assert.deepEqual(page.errors, [], `no errors for ${search}`);
    await page.close();
  }
});

check('UF travels in the shared link and scopes the answer and cards', async () => {
  const probe = await at(1440);
  const data = await published(probe);
  await probe.close();
  const ufs = [...new Set(data.people.map(p => p.uf).filter(Boolean))].sort();
  const uf = ufs[0];
  assert.ok(ufs.length > 1, 'the data has more than one UF');
  const inUF = rankNames(data, { uf }).slice(0, 3).map(r => r.name);
  const page = await at(1440);
  await page.locator(`[data-p-uf="${uf}"]`).click();
  await page.locator('[data-p=apply-state]').click();
  const link = await page.evaluate(() => location.search);
  assert.equal(new URLSearchParams(link).get('uf'), uf, `uf in ${link}`);
  await page.close();
  const reopened = await at(1440, { search: `${link}&q=${encodeURIComponent('Quem mais gastou?')}` });
  assert.equal(await reopened.evaluate(() => window.Clareia.state.uf), uf, 'uf restored');
  assert.deepEqual(await reopened.locator('.answer-row b').allInnerTexts(), inUF, 'answer scoped to the UF');
  assert.deepEqual(await reopened.locator('.rank-card .person-name').allInnerTexts(), inUF, 'cards scoped to the UF');
  await reopened.close();
  const bogus = await at(1440, { search: '?uf=ZZ' });
  assert.equal(await bogus.evaluate(() => window.Clareia.state.uf), 'Brasil', 'unknown UF ignored');
  await bogus.close();
  const brasil = await at(1440, { search: `?q=${encodeURIComponent('Quem mais gastou?')}` });
  assert.equal((await searchOf(brasil)).get('uf'), null, 'Brasil is not written');
  await brasil.close();
});

const channels = css => css.match(/-?[\d.]+/g).slice(0, 3).map(Number);
const luminance = css => {
  const c = channels(css).map(v => (css.startsWith('color(') ? v : v / 255)).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

check('map shades only positive values and gives net-negative tiles their own style', async () => {
  // The data has deputies in every state, so one state is emptied (nobody confirmed in office) to have a tile with no data to compare with.
  const data = await published();
  const smallest = Object.entries(data.index.people.filter(p => p.uf).reduce((m, p) => ({ ...m, [p.uf]: [...(m[p.uf] || []), p.id] }), {})).sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0]))[0];
  const page = await at(1440, { search: `?q=${encodeURIComponent('Quem mais gastou com auxílio-moradia?')}`, before: withoutExercise(smallest[1]) });
  const cat = await page.evaluate(() => window.Clareia.state.category);
  const byUf = {};
  for (const p of data.people.filter(p => p.uf && p.uf !== smallest[0])) byUf[p.uf] = (byUf[p.uf] || 0) + sumOf(p, cat);
  needCase(Object.values(byUf).some(v => v < 0), 'real data has a net-negative state for this category');
  const maxPositive = Math.max(0, ...Object.values(byUf).filter(v => v > 0));
  const read = uf => page.locator(`[data-p-uf="${uf}"]`).evaluate(g => {
    const path = g.querySelectorAll('path')[1], cs = getComputedStyle(path);
    return { cls: g.getAttribute('class'), style: path.getAttribute('style'), aria: g.getAttribute('aria-label'), value: g.querySelector('.tile-value')?.textContent, fill: cs.fill, dash: cs.strokeDasharray, stroke: cs.stroke, ink: getComputedStyle(g.querySelector('text')).fill };
  });
  const empty = await page.locator('.uf-tile:not(.has-data)').first().evaluate(g => { const cs = getComputedStyle(g.querySelectorAll('path')[1]); return { fill: cs.fill, dash: cs.strokeDasharray, stroke: cs.stroke }; });
  for (const [uf, cents] of Object.entries(byUf)) {
    const tile = await read(uf);
    if (cents < 0) {
      assert.ok(/\bnegative\b/.test(tile.cls), `${uf} has the negative class`);
      assert.ok(!/fill-opacity/.test(tile.style || ''), `${uf} is not on the accent intensity scale: ${tile.style}`);
      const expected = tileText(cents);
      assert.equal(clean(tile.value), expected, `${uf} keeps its value`);
      assert.ok(tile.aria.includes(brl(cents)), `${uf} aria-label keeps the exact value: ${tile.aria}`);
      assert.notEqual(tile.dash, 'none', 'negative tiles are dashed');
      assert.notEqual(`${tile.fill}|${tile.dash}|${tile.stroke}`, `${empty.fill}|${empty.dash}|${empty.stroke}`, 'distinct from the no-data look');
      assert.ok(contrast(tile.ink, tile.fill) >= 4.5, `text contrast ${contrast(tile.ink, tile.fill).toFixed(2)} on ${tile.fill}`);
    } else {
      assert.ok(!/\bnegative\b/.test(tile.cls), `${uf} is not negative`);
      const opacity = Number(/fill-opacity:\s*([\d.]+)/.exec(tile.style)?.[1]);
      const expected = 0.2 + 0.8 * (maxPositive ? cents / maxPositive : 0);
      assert.ok(Math.abs(opacity - expected) < 1e-6, `${uf} opacity ${opacity}, expected ${expected} for ${cents}`);
    }
  }
  assert.ok((await text(page.locator('.map-key'))).includes('Valor líquido negativo'), 'legend names the negative style');
  await page.close();
  const normal = await at(1440);
  assert.ok(!(await text(normal.locator('.map-key'))).includes('Valor líquido negativo'), 'no negative entry without a negative tile');
  await normal.close();
});

check('unanswerable question reports any active filter, app or portal', async () => {
  const ask = page => page.evaluate(() => window.Clareia.ask('Quem votou na reforma?', false));
  const message = page => page.locator('.answer-message p').innerText().then(clean);
  const cases = {
    'map selection': async page => { await page.locator('[data-p-uf="SP"]').click(); },
    'map metric': async page => { await page.locator('[data-p=map-metric][data-value=average]').click(); },
    'month': async page => { await page.locator('[data-p-month="1"]').click(); },
    'highlight': async page => { await page.locator('.donut-legend [data-p-highlight]:not(:disabled)').first().click(); },
  };
  for (const [name, act] of Object.entries(cases)) {
    const page = await at(1440);
    await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
    await act(page);
    await ask(page);
    assert.match(await message(page), /filtros ativos foram limpos/i, `${name}: ${await message(page)}`);
    await ask(page);
    assert.doesNotMatch(await message(page), /limpos/i, `${name}: second time nothing to clear`);
    await page.close();
  }
  const range = await at(1440, { before: stub({ months: [1, 2, 3] }) });
  await range.locator('#linked-from').evaluate(el => { el.value = 2; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await ask(range);
  assert.match(await message(range), /filtros ativos foram limpos/i, 'comparison range');
  await range.close();
  const idle = await at(1440);
  await ask(idle);
  assert.doesNotMatch(await message(idle), /limpos/i, 'nothing active, nothing claimed');
  await idle.close();
});

check('donut readout returns to its rest text after the preview ends', async () => {
  const page = await at(1440, { search: `?q=${encodeURIComponent('Quem mais gastou com auxílio-moradia?')}` });
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  const readout = () => page.locator('.donut-readout').innerText().then(clean);
  const rest = await readout();
  const row = page.locator('.donut-legend [data-p-highlight]:not(:disabled)').first();
  await row.hover();
  assert.notEqual(await readout(), rest, 'hover previews the row');
  await page.mouse.move(2, 2);
  assert.equal(await readout(), rest, 'pointer leaving restores the rest text');
  assert.equal(await page.locator('.donut-legend .is-preview').count(), 0, 'no preview highlight left');
  await row.focus();
  assert.notEqual(await readout(), rest, 'focus previews the row');
  await page.evaluate(() => document.activeElement.blur());
  assert.equal(await readout(), rest, 'blur restores the rest text');
  await page.close();
});

check('Voltar aos registros returns to the list the reader came from', async () => {
  const rows = page => page.locator('#detail .record-row').evaluateAll(trs => trs.map(tr => `${tr.dataset.id}|${tr.dataset.record}`));
  const snapshot = async page => ({ title: await text(page.locator('#detail-title')), rows: await rows(page), total: await text(page.locator('#detail .record-list-total')), note: await text(page.locator('#detail .records-note').first()) });
  const roundTrip = async (page, name) => {
    const before = await snapshot(page);
    assert.ok(before.rows.length > 1, `${name}: list has rows`);
    const target = page.locator('#detail .record-row').last();
    const id = await target.getAttribute('data-record');
    await target.locator('button').click();
    await page.locator('#detail .text-button', { hasText: 'Voltar aos registros' }).click();
    assert.deepEqual(await snapshot(page), before, `${name}: same list after going back`);
    assert.equal(await page.evaluate(() => document.activeElement.closest('.record-row')?.dataset.record), id, `${name}: focus returns to the opened row`);
  };
  const closeDetail = page => page.locator('#detail .close-button').click();
  const page = await at(1440);
  await page.locator('[data-p-summary=expenses]').click();
  await firstEvidencePerson(page);
  await roundTrip(page, 'panorama');
  await closeDetail(page);
  await page.evaluate(() => document.querySelector('#despesas').scrollIntoView());
  await page.locator('.supplier-list [data-p-supplier]').first().click();
  await firstEvidencePerson(page);
  await roundTrip(page, 'supplier');
  await closeDetail(page);
  await page.locator('.donut-legend [data-p-highlight]:not(:disabled)').first().click();
  await page.locator('[data-p-drill]').click();
  await page.locator('#detail .supplier-list [data-p-supplier]').first().click();
  await firstEvidencePerson(page);
  await roundTrip(page, 'category supplier');
  await closeDetail(page);
  await page.evaluate(() => document.querySelector('.linked-lines').scrollIntoView());
  await page.locator('.chart-point').first().click();
  await page.waitForSelector('#detail[open] .record-row');
  await roundTrip(page, 'chart month');
  await closeDetail(page);
  await openRecords(page, (await published(page)).people[0].id);
  await page.waitForSelector('#detail[open] .record-row');
  await roundTrip(page, 'deputy list');
  await page.close();
});

check('map metric is a segmented control', async () => {
  const page = await at(1440);
  assert.equal(await page.locator('#map-metric').count(), 0, 'no native select');
  const total = page.locator('[data-p=map-metric][data-value=total]'), average = page.locator('[data-p=map-metric][data-value=average]');
  assert.equal(await total.getAttribute('aria-pressed'), 'true');
  await average.focus();
  await page.keyboard.press('Enter');
  assert.equal(await average.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.value), 'average', 'focus stays on the choice');
  await page.close();
});

check('party is never shown as if it were the party of the period without approved coverage', async () => {
  const page = await at(1440);
  const summary = await page.evaluate(async () => { const m = await fetch('/manifest.json').then(r => r.json()); return fetch('/' + m.base + '/summary.json').then(r => r.json()); });
  const contexts = await page.locator('.editorial-person-context').allInnerTexts();
  assert.ok(contexts.length > 0, 'cards rendered');
  if (!summary.coverageId) for (const c of contexts) assert.match(c, /\(atual\)|Deputado/, c);
  await page.close();
});

check('approved activity lists bills and votes per deputy, loaded only on demand, with no money beside them', async () => {
  const requests = [];
  const page = await at(1440, { before: async p => {
    p.on('request', r => { if (r.url().includes('/atividade/')) requests.push(r.url()); });
    await p.route('**/summary.json', async route => { const res = await route.fetch(), s = await res.json(); s.billsId = 'b'; s.votesId = 'v'; s.billsYears = [2025]; s.votesYears = [2025]; for (const q of s.people) { q.bills = { proposed: 2, joint: 1, coauthored: 1, norms: 1 }; q.votes = { Sim: 3, 'Não': 1 }; } await route.fulfill({ response: res, json: s }); });
    await p.route('**/atividade/*.json', route => route.fulfill({ json: { bills: [{ id: 77, type: 'PL', number: 1, year: 2025, summary: '<u>Ementa</u>', situation: 'Aguardando Parecer', situationAt: '2025-04-01T10:00', norm: null, proponent: true, joint: false }], votes: [{ id: '1-1', date: '2025-03-01', organ: 'PLEN', kind: 'requerimento', description: 'Rejeitado o Requerimento', matters: ['PL 1/2025'], category: 'Sim' }] } }));
  } });
  await page.locator('#projetos .activity-item').first().waitFor();
  const bills = await text(page.locator('#projetos')), votes = await text(page.locator('#votacoes'));
  assert.match(bills, /PL 1\/2025/); assert.match(bills, /<u>Ementa<\/u>/, 'source text is escaped'); assert.doesNotMatch(bills, /ainda não foram coletados/); assert.doesNotMatch(bills + votes, /R\$/, 'no money in activity');
  assert.match(votes, /Requerimento/); assert.match(votes, /Voto registrado: Sim/);
  assert.equal(await page.locator('#projetos .activity-item a').first().getAttribute('href'), 'https://www.camara.leg.br/propostas-legislativas/77');
  assert.equal(new Set(requests).size, 1, 'only the selected deputy is fetched');
  await page.close();
});

check('compact money uses milhões from one million up', async () => {
  const page = await at(1440);
  const out = await page.evaluate(() => [99999999, 199600000, 100000000, 150000000, 645249188, -645249188].map(c => window.Clareia.compact(c).replace(/\s+/g, ' ')));
  assert.deepEqual(out, ['R$ 1 milhão', 'R$ 2 milhões', 'R$ 1 milhão', 'R$ 1,5 milhão', 'R$ 6,45 milhões', '−R$ 6,45 milhões']);
  await page.close();
});

for (const width of [1440, 390]) check(`twelve month bars keep their value labels apart (${width})`, async () => {
  const page = await at(width, { before: stub({ months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }) });
  await page.locator('.p-mini-bars .bar-value').first().waitFor({ state: 'attached' });
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.p-mini-bars .bar-value')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
  assert.equal(boxes.length, 12);
  boxes.slice(1).forEach((b, i) => assert.ok(b[0] >= boxes[i][1] - 0.5, `label ${i + 1} overlaps the next`));
  await page.close();
});

check('activity lists start at five, grow by five and can be searched', async () => {
  const page = await at(1440, { before: async p => {
    await p.route('**/summary.json', async route => { const res = await route.fetch(), s = await res.json(); s.billsId = 'b'; s.votesId = 'v'; s.billsYears = [2025]; s.votesYears = [2025]; for (const q of s.people) { q.bills = { proposed: 25, joint: 0, coauthored: 0, norms: 0 }; q.votes = { Sim: 1 }; } await route.fulfill({ response: res, json: s }); });
    await p.route('**/atividade/*.json', route => route.fulfill({ json: { bills: Array.from({ length: 25 }, (_, i) => ({ id: i + 1, type: 'PL', number: i + 1, year: 2025, summary: i === 24 ? 'Educação indígena' : 'Assunto geral', situation: 'Aguardando Parecer', situationAt: null, norm: null, proponent: true, joint: false })), votes: [] } }));
  } });
  try {
    const items = page.locator('#bills-rows .activity-item'), more = page.locator('#bills-rows .activity-more');
    await items.first().waitFor();
    assert.equal(await items.count(), 5);
    await more.click(); assert.equal(await items.count(), 10);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.p), 'activity-more', 'focus stays on the button');
    for (const n of [15, 20, 25]) { await more.click(); assert.equal(await items.count(), n); }
    assert.equal(await more.count(), 0);
    await page.locator('#activity-search-bills').fill('educacao');
    assert.equal(await items.count(), 1); assert.equal(await page.evaluate(() => document.activeElement.id), 'activity-search-bills', 'typing keeps focus');
    await page.locator('#activity-search-bills').fill('zzzz'); assert.match(await text(page.locator('#bills-rows')), /Nada encontrado/);
    assert.match(await text(page.locator('#pessoas')), /25 projetos como proponente/);
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
});

check('every portrait fills its frame', async () => {
  for (const width of [1440, 390]) {
    const page = await at(width, { reducedMotion: 'reduce' });
    try {
      await page.waitForFunction(() => document.querySelector('#hero-portrait img')?.complete ?? true);
      assert.equal(await page.locator('.photo.low-res').count(), 0);
      const failures = await page.locator('.photo img').evaluateAll(imgs => imgs.filter(img => img.complete).flatMap(img => {
        const image = img.getBoundingClientRect(), frame = img.closest('.photo').getBoundingClientRect();
        const fillsFrame = ['x', 'y', 'width', 'height'].every(key => Math.abs(image[key] - frame[key]) <= 1);
        return img.naturalWidth > 0 && fillsFrame ? [] : [{ src: img.currentSrc || img.src, naturalWidth: img.naturalWidth, image, frame }];
      }));
      assert.deepEqual(failures, [], `portraits at ${width}px`);
    } finally {
      await page.close();
    }
  }
});

check('changing the deputy swaps the activity list without blanking the section', async () => {
  const page = await at(1440, { before: async p => {
    await p.route('**/summary.json', async route => { const res = await route.fetch(), s = await res.json(); s.billsId = 'b'; s.votesId = 'v'; s.billsYears = [2025]; s.votesYears = [2025]; for (const q of s.people) { q.bills = { proposed: 1, joint: 0, coauthored: 0, norms: 0 }; q.votes = { Sim: q.id % 1000 }; } await route.fulfill({ response: res, json: s }); });
    await p.route('**/atividade/*.json', async route => { await new Promise(r => setTimeout(r, 150)); const id = route.request().url().match(/(\d+)\.json/)[1]; await route.fulfill({ json: { bills: [], votes: [{ id: id + '-1', date: '2025-03-01', organ: 'PLEN', kind: 'merito', description: 'Deputado ' + id, matters: [], category: 'Sim' }] } }); });
  } });
  await page.locator('#votes-rows .activity-item').first().waitFor();
  const before = await text(page.locator('#votes-rows .activity-item').first());
  await page.evaluate(() => { window.__section = document.querySelector('#votes-list'); window.__blank = 0; new MutationObserver(() => { if (/Carregando/.test(document.querySelector('#votes-list')?.textContent || '')) window.__blank++; }).observe(document.querySelector('#votacoes'), { childList: true, subtree: true }); });
  await page.locator('#activity-votes').focus();
  const other = await page.locator('#activity-votes option').nth(1).getAttribute('value');
  await page.locator('#activity-votes').selectOption(other);
  await page.waitForFunction(old => document.querySelector('#votes-rows .activity-item')?.textContent.replace(/\s+/g, ' ').trim() !== old, before);
  assert.equal(await page.evaluate(() => window.__blank), 0, 'never shows the loading state');
  assert.equal(await page.evaluate(() => window.__section === document.querySelector('#votes-list')), true, 'section is not rebuilt');
  assert.equal(await page.locator('#activity-bills').inputValue(), other, 'both selectors follow');
  await page.close();
});

check('someone without confirmed exercise shows no zero and leaves the spending ranking', async () => {
  const data = await published();
  const found = data.summary.people.find(q => data.withoutData.includes(q.id) && q.months.every(m => ['unknown', 'outside', 'conflict'].includes(m.exercise)) && q.records === 0);
  needCase(found, 'no deputy without any confirmed exercise month');
  const target = found.id;
  const page = await at(1440);
  const card = await revealCard(page, target);
  assert.match(await text(card), new RegExp(`Sem exercício confirmado em ${data.year}`)); assert.doesNotMatch(await text(card), /R\$ 0,00/);
  assert.equal(await page.evaluate(id => window.Clareia.ranking ? window.Clareia.ranking('gastos').some(p => p.officialId === id) : false, target), false);
  assert.equal(await page.locator(`.editorial-rank [data-id="${target}"]`).count(), 0, 'not in the ranking');
  assert.equal(await page.locator(`.bar-row[data-id="${target}"]`).count(), 0, 'no bar');
  await page.close();
});

check('a test notice and held months are shown when the version declares them', async () => {
  // Without an approved coverage the page divides by the published months minus the ones the index declares held.
  const { months, index } = await published();
  const page = await at(1440, { before: async p => {
    await p.route('**/summary.json', async route => { const res = await route.fetch(), s = await res.json(); Reflect.deleteProperty(s, 'coverageId'); await route.fulfill({ response: res, json: s }); });
    await p.route('**/index.json', async route => { if (/\/(?:votacoes|senadores|share)\/index\.json(?:$|\?)/.test(route.request().url())) return route.fallback(); const res = await route.fetch(), j = await res.json(); j.validation.testNotice = 'Versão de teste.'; j.validation.heldMonths = { [j.scope.ids[0]]: 1 }; await route.fulfill({ response: res, json: j }); });
  } });
  assert.equal(await text(page.locator('.test-notice')), 'Versão de teste.');
  assert.equal(await page.evaluate(id => window.ClareiaData.dataset().find(p => p.officialId === id).months, index.scope.ids[0]), months.length - 1);
  await page.close();
});

check('the question button uses the Clareia icon', async () => {
  const page = await at(390);
  const icon = page.locator('.assistant-launcher img.assistant-spark');
  assert.equal(await icon.getAttribute('src'), '/icon.svg');
  assert.ok(await icon.evaluate(i => i.complete && i.naturalWidth > 0), 'icon loaded');
  assert.doesNotMatch(await text(page.locator('.assistant-launcher')), /✳/);
  await page.close();
});

check('the initial load fetches no individual record file', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), urls = [];
  page.on('request', r => urls.push(r.url()));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.locator('#despesas .donut-hole strong').waitFor();
  assert.deepEqual(urls.filter(u => /despesas\.(json|csv)/.test(u)), [], 'no despesas file on load');
  assert.ok(urls.some(u => u.endsWith('/fornecedores.json')), 'supplier totals loaded');
  await page.close();
});

check('every aggregate equals the published records, and categories keep their order', async () => {
  const page = await at(1440);
  const diff = await page.evaluate(async () => {
    const D = window.ClareiaData, out = [], byCategory = new Map();
    for (const p of D.dataset()) {
      const res = await fetch(D.recordsUrl(p.officialId)), raw = res.status === 404 ? [] : await res.json(), want = new Map();
      for (const r of raw) { const k = [r.month - 1, r.category, r.supplierLabel ?? r.supplier].join('|'), w = want.get(k) || [0, 0]; w[0] += r.cents; w[1]++; want.set(k, w); }
      // The site ranks categories by the size of each month/category/supplier cell, so refunds inside a cell net out first.
      for (const [k, w] of want) { const c = k.split('|')[1]; byCategory.set(c, (byCategory.get(c) || 0) + Math.abs(w[0])); }
      const got = new Map(p.cells.map(c => [[c.month, c.category, c.supplier].join('|'), [c.amount, c.count]]));
      if (got.size !== want.size) out.push(`${p.name}: ${got.size} cells for ${want.size} groups`);
      for (const [k, w] of want) { const g = got.get(k); if (!g || g[0] !== w[0] || g[1] !== w[1]) out.push(`${p.name} ${k}: ${g} vs ${w}`); }
      if (p.total !== raw.reduce((n, r) => n + r.cents, 0)) out.push(`${p.name}: total ${p.total}`);
    }
    const order = [...byCategory].sort((a, b) => b[1] - a[1]).map(([c]) => c);
    if (order.join('|') !== D.categories.join('|')) out.push('category order differs: ' + D.categories.join(', '));
    return out;
  });
  assert.deepEqual(diff, []);
  await page.close();
});

check('a record list loads on demand with one row per counted record', async () => {
  const page = await at(1440), urls = [];
  page.on('request', r => urls.push(r.url()));
  const id = (await peopleOf(page))[0];
  await openRecords(page, id);
  const expected = await page.evaluate(id => window.Clareia.count(window.Clareia.cells(window.Clareia.person(String(id)))), id);
  assert.equal(await page.locator('#detail .record-row').count(), expected);
  assert.equal(urls.filter(u => u.includes('/despesas.json')).length, 1, 'only that deputy file');
  await page.close();
});

check('a failed record file shows a notice and no number', async () => {
  const page = await at(1440, { before: p => p.route('**/deputados/*/despesas.json', route => route.fulfill({ status: 500, body: '' })) });
  await page.locator('.bar-row').first().click();
  await page.waitForSelector('#detail[open]');
  await page.locator('#detail [data-action=records]').click();
  await page.locator('#detail [role=alert]').waitFor();
  const body = await text(page.locator('#detail-body'));
  assert.match(body, /Registros indisponíveis agora. Nenhum valor foi estimado./);
  assert.doesNotMatch(body, /R\$/);
  await page.close();
});

check('suppliers inside a category are listed from the largest total', async () => {
  const page = await at(1440);
  await page.locator('#despesas .donut-legend [data-p-highlight]').first().click();
  await page.locator('#despesas [data-p-drill]').click();
  await page.waitForSelector('#detail[open]');
  const values = await page.locator('#detail [data-p-supplier] b').allInnerTexts();
  const cents = values.map(v => Number(v.replace(/[^\d,−-]/g, '').replace(',', '').replace('−', '-')));
  assert.ok(cents.length > 1, 'more than one supplier');
  assert.ok(cents.every((c, i) => i === 0 || cents[i - 1] >= c), `not descending: ${values.join(', ')}`);
  await page.close();
});

check('the supplier list grows ten at a time and can be searched', async () => {
  const page = await at(1440);
  const items = () => page.locator('#despesas .supplier-list > button').count();
  assert.equal(await items(), 8);
  const total = Number((await text(page.locator('[data-p=more-suppliers]'))).match(/de ([\d.]+) fornecedores/)[1].replace(/\./g, ''));
  await page.locator('[data-p=more-suppliers]').click();
  assert.equal(await items(), Math.min(18, total));
  await page.locator('[data-p=fewer-suppliers]').click();
  assert.equal(await items(), 8);
  const name = await page.locator('#despesas .supplier-list [data-p-supplier]').nth(3).getAttribute('data-p-supplier');
  await page.locator('#supplier-search').fill(name.slice(0, 6).toLowerCase());
  const names = await page.locator('#despesas .supplier-list [data-p-supplier]').evaluateAll(bs => bs.map(b => b.dataset.pSupplier));
  assert.ok(names.includes(name) && names.every(n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(name.slice(0, 6).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())), 'search filters by name');
  await page.locator('#supplier-search').fill('zzzz-nenhum');
  assert.match(await text(page.locator('#despesas .supplier-list')), /Nenhum fornecedor encontrado/);
  await page.close();
});

check('the Panorama records dialog lists deputies from the totals and fetches one file per opened deputy', async () => {
  const page = await at(1440), urls = [];
  page.on('request', r => urls.push(r.url()));
  await page.locator('[data-p-summary=expenses]').click();
  await page.waitForSelector('#detail[open] [data-p-evidence-person]');
  const people = await page.evaluate(() => window.ClareiaData.dataset().filter(p => p.cells.length).length);
  assert.equal(await page.locator('#evidence-people tbody tr').count(), Math.min(10, people));
  while (await page.locator('[data-p=evidence-more]').count()) await page.locator('[data-p=evidence-more]').click();
  assert.equal(await page.locator('#evidence-people tbody tr').count(), people);
  const cents = s => Number(s.replace(/[^\d,−-]/g, '').replace(',', '').replace('−', '-'));
  const sum = (await page.locator('#evidence-people tbody td:nth-child(3)').allInnerTexts()).reduce((n, s) => n + cents(s), 0);
  assert.equal(sum, cents((await text(page.locator('#detail .calculation-result'))).split(' Soma')[0]), 'rows add up to the total');
  assert.equal(urls.filter(u => u.includes('/despesas.json')).length, 0, 'no record file for the table');
  const first = await page.locator('#detail [data-p-evidence-person]').first().innerText();
  await page.locator('#evidence-search').fill(first.split(' ')[0]);
  assert.ok((await page.locator('#evidence-people tbody tr').count()) >= 1);
  await page.locator('#detail [data-p-evidence-person]').first().click();
  await page.waitForSelector('#detail[open] .record-row');
  assert.equal(urls.filter(u => u.includes('/despesas.json')).length, 1, 'only the opened deputy');
  await page.locator('#detail [data-p=evidence-back]').click();
  assert.equal(await page.locator('#evidence-search').inputValue(), first.split(' ')[0], 'Voltar keeps the search');
  await page.close();
});

check('a slow record file never fills a later request for another deputy', async () => {
  let slow;
  const page = await at(1440, { before: p => p.route('**/deputados/*/despesas.json', async route => { if (slow && route.request().url().includes('/' + slow + '/')) await new Promise(r => setTimeout(r, 1500)); await route.continue(); }) });
  const [a, b] = await page.evaluate(() => window.Clareia.all().filter(p => p.cells.length).slice(0, 2).map(p => p.id));
  slow = b;
  await page.evaluate(([a, b]) => { window.Clareia.recordTable(window.Clareia.person(a)); window.Clareia.recordTable(window.Clareia.person(b)); }, [a, b]);
  await recordsShown(page);
  await page.waitForTimeout(1800);
  assert.deepEqual([...new Set(await page.locator('#detail .record-row').evaluateAll(trs => trs.map(tr => tr.dataset.id)))], [b]);
  await page.close();
});

check('a deputy with a held month shows a partial total outside rankings, and one fully held shows no zero', async () => {
  const data = await published();
  // One real deputy with a single month held for review; a second one is stubbed so that every one of his months is held, which the real data has nobody for.
  const partial = data.summary.people.find(q => !data.withoutData.includes(q.id) && q.months.filter(m => m.held).length === 1 && q.records > 0).id;
  const held = data.people.find(p => p.id !== partial).id;
  const page = await at(1440, { before: async p => {
    await p.route('**/summary.json', async route => { const res = await route.fetch(), s = await res.json(); for (const q of s.people) if (q.id === held) { for (const m of q.months) Object.assign(m, { held: true, exercise: 'full', cents: 0, records: 0 }); Object.assign(q, { cents: 0, records: 0, heldMonths: q.months.map(m => m.month), comparable: false }); } await route.fulfill({ response: res, json: s }); });
    await p.route('**/fornecedores.json', async route => { const res = await route.fetch(), f = await res.json(); f.people[held] = []; await route.fulfill({ response: res, json: f }); });
  } });
  const ranked = await page.evaluate(() => window.Clareia.ranking('gastos').map(p => p.officialId));
  assert.equal(ranked.includes(partial), false, 'partial total not ranked'); assert.equal(ranked.includes(held), false, 'held not ranked');
  assert.match(await text(await revealCard(page, partial)), /parcial · 1 mês em revisão/);
  assert.equal(await page.locator(`#pessoas .directory-card [data-p-add-compare="${partial}"]`).count(), 0, 'no compare for a partial total');
  const card = await revealCard(page, held);
  assert.match(await text(card), /Em revisão/); assert.doesNotMatch(await text(card), /R\$ 0,00/);
  await page.evaluate(id => window.Clareia.profile(String(id)), held);
  assert.equal(await page.locator('#detail .category-row').count(), 0);
  assert.doesNotMatch(await text(page.locator('#detail .profile-stats')), /R\$ 0,00/);
  assert.match(await text(page.locator('#detail .profile-stats')), /Em revisão/);
  await page.close();
});

check('long lists of deputies show a step at a time with more and less', async () => {
  const page = await at(1440);
  const html = (...a) => page.evaluate(a => window.Clareia.listMore(...a), a);
  assert.equal(await html(8, 10, 10, 'bars', 'deputados'), '', 'no controls when everything fits');
  const first = await html(25, 10, 10, 'bars', 'deputados');
  assert.match(first, /Mostrando 10 de 25 deputados/); assert.match(first, /Mostrar mais 10/); assert.doesNotMatch(first, /Mostrar menos/);
  const last = await html(25, 30, 10, 'bars', 'deputados');
  assert.match(last, /Mostrando 25 de 25/); assert.doesNotMatch(last, /Mostrar mais/); assert.match(last, /Mostrar menos/);
  assert.match(await html(25, 20, 10, 'roster', 'deputados'), /Mostrar mais 5/);
  await page.close();
});

check('deputy lists are alphabetical, complete and searchable through visible suggestions', async () => {
  const page = await at(1440);
  const total = await page.evaluate(() => window.Clareia.all().length);
  for (const id of ['compare-a', 'compare-b']) {
    const select = page.locator(`#${id}`);
    const options = select.locator('option');
    assert.equal(await options.count(), 1, `${id} mounts only the selected deputy before focus`);
    await select.focus();
    const names = await options.allInnerTexts();
    assert.equal(names.length, total, `${id} lists every deputy`);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'pt-BR')), `${id} sorted`);
  }
  await page.locator('#compare-a').focus();
  const options = await page.locator('#compare-a option').evaluateAll(os => os.map(o => ({ value: o.value, text: o.textContent })));
  const current = await page.locator('#compare-a').inputValue(), target = options.find(o => o.value !== current), word = target.text.split(' · ')[0].split(' ')[0].toLowerCase();
  await page.locator('#compare-a-filter').fill(word);
  assert.equal(await page.locator('#compare-a-options').isVisible(), true, 'suggestions are visible while typing');
  assert.equal(await page.locator('#compare-a-filter').getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('#compare-a option').count(), total, 'the select keeps the full list');
  await page.locator('#compare-a-options [role=option]', { hasText: target.text.split(' · ')[0] }).first().click();
  await page.waitForFunction(v => document.querySelector('#compare-a')?.value === v, target.value);
  assert.match(await text(page.locator('#comparacao')), new RegExp(target.text.split(' · ')[0]), 'comparison follows the chosen deputy');
  const other = options.find(o => o.value !== target.value && o.value !== current) || options.find(o => o.value !== target.value);
  await page.locator('#compare-b-filter').fill(other.text.split(' · ')[0].toLowerCase());
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await page.waitForFunction(v => document.querySelector('#compare-b')?.value === v, other.value);
  const now = await page.locator('#compare-a').inputValue();
  await page.locator('#compare-a-filter').fill('zzz-ninguem');
  assert.match(await text(page.locator('#compare-a-options')), /Nenhum deputado encontrado/);
  assert.equal(await page.locator('#compare-a').inputValue(), now, 'no match keeps the current choice');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#compare-a-options').isVisible(), false, 'Escape closes the suggestions');
  await page.close();
});
check('views opened inside the dialog can go back step by step to the profile', async () => {
  const page = await at(1440);
  const title = () => text(page.locator('#detail-title'));
  const back = async () => (await page.locator('#detail .dialog-back').count()) ? text(page.locator('#detail .dialog-back')) : null;
  const id = (await peopleOf(page))[0];
  await page.evaluate(id => { const b = document.createElement('button'); b.dataset.action = 'profile'; b.dataset.id = id; b.id = 'probe-profile'; document.body.append(b); }, id);
  const openProfile = () => page.evaluate(() => document.querySelector('#probe-profile').click());
  await openProfile();
  assert.equal(await title(), 'Perfil do representante'); assert.equal(await back(), null, 'a view opened from the page has no way back');
  await page.locator('#detail [data-action=evidence][data-kind=gastos]').first().click();
  assert.equal(await back(), '← Voltar: Perfil do representante');
  await page.locator('#detail [data-action=records]').first().click(); await recordsShown(page);
  assert.equal(await back(), '← Voltar: Como chegamos nisso?');
  assert.equal(await page.locator('#detail', { hasText: 'Voltar ao cálculo' }).count(), 0, 'no second back button');
  await page.locator('#detail .dialog-back').click(); assert.equal(await title(), 'Como chegamos nisso?');
  await page.locator('#detail .dialog-back').click(); assert.equal(await title(), 'Perfil do representante'); assert.equal(await back(), null);
  await page.keyboard.press('Escape'); await openProfile();
  assert.equal(await back(), null, 'closing the dialog clears the trail');
  await page.close();
});

check('rankings need the minimum months of exercise and the average divides by months of exercise only', async () => {
  const data = await published();
  const min = Math.min(6, data.months.length), short = data.summary.people.find(q => !data.withoutData.includes(q.id) && exercisedMonths(q) < min && !q.months.some(m => m.held) && !q.months.some(reviewOutside));
  assert.ok(short, 'the published data has a deputy with fewer months of exercise than the minimum');
  const page = await at(1440);
  const info = await page.evaluate(id => { const C = window.Clareia, p = C.person(String(id)); return { min: C.MIN_MONTHS, exercised: p.exercisedMonths, months: p.months, ranked: C.ranking('gastos').some(x => x.officialId === id), few: C.fewMonths(p), coverage: window.ClareiaData.coverage.length }; }, short.id);
  assert.equal(info.min, min);
  assert.equal(info.exercised, exercisedMonths(short), 'months of exercise follow the published months');
  assert.equal(info.few, true); assert.equal(info.ranked, false, 'too few months stays out of the ranking');
  assert.equal(info.months, Math.max(1, info.exercised), 'the average divides by months of exercise');
  const card = await revealCard(page, short.id);
  assert.match(await text(card), new RegExp(`exerceu ${info.exercised} de ${info.coverage} meses · fora do ranking`));
  assert.match(await text(page.locator('.ranking-context')), /pelo menos \d+ meses/);
  await page.close();
});

const approvedSummary = (norms, { drop = 0 } = {}) => async p => {
  await p.route('**/summary.json', async route => {
    const res = await route.fetch(), s = await res.json(); s.billsId = 'b'; s.billsYears = [2023, 2024, 2025, 2026];
    s.people.forEach((q, i) => { q.bills = i < drop ? null : { proposed: 5, joint: 0, coauthored: 0, norms: norms(i) }; });
    await route.fulfill({ response: res, json: s });
  });
};

check('projects tab ranks approved projects by count then name, hides Total / Por mês and states definition, period and exclusions', async () => {
  const page = await at(1440, { search: '?aba=projetos', before: approvedSummary(i => (i === 0 ? 0 : i % 3), { drop: 2 }) });
  await page.waitForSelector('#comparison .bar-row');
  assert.equal(await page.locator('.metric-toggle').count(), 0, 'Total / Por mês is hidden on the projects tab');
  const rows = await page.locator('#comparison .bar-row').evaluateAll(els => els.map(el => [el.querySelector('.bar-name').textContent, Number(el.querySelector('.bar-value').textContent.replace(/\D/g, ''))]));
  assert.equal(rows.length, 10);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1][1] > rows[i][1] || (rows[i - 1][1] === rows[i][1] && rows[i - 1][0].localeCompare(rows[i][0], 'pt-BR') <= 0), `row ${i} out of order`);
  const note = await text(page.locator('.ranking-context'));
  assert.match(note, /2023–2026/); assert.match(note, /proponente/); assert.match(note, /Projetos apresentados não equivalem a leis aprovadas\./);
  assert.match(note, /2 ficam fora porque as proposições deles não foram coletadas, e não aparecem com zero/);
  assert.equal(await page.locator('.ranking-context [data-action=methodology]').count(), 1);
  const total = await page.evaluate(() => window.Clareia.all().length);
  assert.match(note, new RegExp(`Inclui ${total - 2} de ${total} deputados`));
  assert.equal(await page.locator('#comparison [data-action=bars-more]').count(), 1);
  await page.locator('#comparison .bar-row').first().click();
  await page.waitForSelector('#detail[open]');
  assert.match(await text(page.locator('#detail')), /Projetos aprovados/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

check('comparison shows each deputy approved projects apart from the money bars, never mixed with spending', async () => {
  const page = await at(1440, { before: approvedSummary(i => i % 4 + 1, { drop: 0 }) });
  await page.locator('#comparacao').scrollIntoViewIfNeeded();
  const got = await page.evaluate(() => {
    const C = window.Clareia, ids = ['#compare-a', '#compare-b'].map(s => document.querySelector(s).value);
    return { ids, expected: ids.map(id => C.approvedText(C.all().find(p => String(p.id) === id))), shown: [...document.querySelectorAll('.compare-projects button b')].map(e => e.textContent), inBars: document.querySelectorAll('.compare-breakdown .compare-projects, .compare-category .compare-projects').length, board: document.querySelector('.comparison-board').innerText, block: document.querySelector('.compare-projects')?.innerText };
  });
  needCase(got.shown.length === 2, 'the comparison shows the projects block');
  assert.deepEqual(got.shown, got.expected);
  assert.equal(got.inBars, 0, 'projects are not a category row');
  assert.match(got.block, /Projetos aprovados\s*2023–2026/); assert.match(got.block, /não tem relação com o valor gasto/);
  assert.doesNotMatch(got.block, /%|R\$/, 'no ratio or money in the projects block');
  assert.doesNotMatch(got.board, /projeto/i, 'the spending board does not mention projects');
  assert.equal(await page.locator('.compare-projects [data-kind=projetos]').count(), 2);
  // the mocked summary points at activity files that the local build does not have
  assert.deepEqual(page.errors.filter(e => !/404/.test(e)), []);
  await page.close();
});

check('every ranking tab renders rows or an explicit empty message with its reason', async () => {
  for (const [label, before] of [['without bills', undefined], ['with bills', approvedSummary(i => i % 4)], ['bills collected for nobody', approvedSummary(() => 0, { drop: 10000 })]]) {
    for (const tab of ['gastos', 'menos', 'projetos']) {
      const page = await at(1440, { search: `?aba=${tab}`, before });
      const rows = await page.locator('#rankings .bar-row').count(), empty = await page.locator('#rankings .empty-state').count();
      assert.ok(rows > 0 || empty > 0, `${label}, tab ${tab}: neither rows nor empty state`);
      if (!rows) assert.match(await text(page.locator('#rankings .empty-state')), tab === 'menos' ? /exercício completo e confirmado/ : /coleta|coletad/i, `${label}, tab ${tab}: empty state gives no reason`);
      await page.close();
    }
  }
});

// Independent of the page: the share of the ceiling recomputed from the summary's months and ceiling table with plain BigInt arithmetic.
async function expectedShares(page) {
  const raw = await page.evaluate(async () => { const m = await (await fetch('/manifest.json')).json(), s = await (await fetch(`/${m.base}/summary.json`)).json(), i = await (await fetch(`/${m.base}/index.json`)).json(); return { s, names: Object.fromEntries(i.people.map(p => [p.id, p.name])) }; });
  const rows = [], noCeiling = new Set(raw.s.ceiling.noCeilingMonths ?? []);
  for (const p of raw.s.people) {
    const withCeiling = p.months.filter(m => !noCeiling.has(m.month));
    const held = p.months.some(m => m.held), exercised = p.months.filter(m => m.exercise !== 'outside' || m.records > 0 || m.exerciseReview).length, none = p.records === 0 && p.months.every(m => !m.exercise || ['unknown', 'outside', 'conflict'].includes(m.exercise));
    if (none || held || withCeiling.some(reviewOutside) || exercised < Math.min(6, p.months.length)) continue;
    const counted = withCeiling.filter(m => (m.exercise !== 'outside' || m.records > 0) && !m.held && m.exercise !== 'partial');
    if (!counted.length || counted.some(m => m.exercise !== 'full' || m.ufStatus !== 'single' || !raw.s.ceiling.byUf[m.uf])) continue;
    const num = counted.reduce((n, m) => n + BigInt(m.cents), 0n), den = counted.reduce((n, m) => n + BigInt(raw.s.ceiling.byUf[m.uf][m.month - 1]), 0n);
    rows.push({ id: p.id, name: raw.names[p.id], num, den, tenths: (num * 2000n + den) / (2n * den), counted, excluded: p.months.filter(m => noCeiling.has(m.month) || ((m.exercise !== 'outside' || m.records > 0) && (m.held || m.exercise === 'partial'))).map(m => ({ ...m, noCeiling: noCeiling.has(m.month) })) });
  }
  return { rows, ceiling: raw.s.ceiling };
}
const pct1 = tenths => (Number(tenths) / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
const reais = cents => clean((Number(cents) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/^-/, '−'));

check('the ranking is always in reais: no measure switch, a stale ?medida=teto link is ignored', async () => {
  for (const search of ['', '?medida=teto']) {
    const page = await at(1440, { search });
    assert.equal(await page.locator('.measure-toggle, [data-measure]').count(), 0, 'no measure switch');
    assert.equal(await page.locator('.metric-toggle [data-metric=mensal]').count(), 1, 'Total / Por mês stays');
    assert.equal(await page.locator('#comparison .bar-money').count(), 0);
    const names = await page.evaluate(() => window.Clareia.ranking('gastos').slice(0, 3).map(p => p.name));
    assert.deepEqual(await page.locator('.rank-card .person-name').allTextContents(), names);
    assert.doesNotMatch(await text(page.locator('.rank-card .value-button').first()), /%/);
    if (!search) assert.deepEqual([...(await searchOf(page)).keys()].filter(k => k !== 'destaque'), [], 'a plain link carries no default parameters');
    assert.equal(page.errors.length, 0, page.errors.join('|'));
    await page.close();
  }
});


check('the comparisons block counts the deputies with a confirmed % of the ceiling, and its note adds up to the rest', async () => {
  const page = await at(1440);
  const s = await page.evaluate(async () => { const m = await (await fetch('/manifest.json')).json(); return (await fetch(`/${m.base}/summary.json`)).json(); });
  if (!s.ceiling) { await page.close(); return; }
  const noCeiling = new Set(s.ceiling.noCeilingMonths ?? []), ok = s.people.filter(p => { const months = p.months.filter(m => !noCeiling.has(m.month)); if (months.some(reviewOutside)) return false; const c = months.filter(m => !m.held && (m.exercise !== 'outside' || m.records > 0) && m.exercise !== 'partial'); return c.length && c.every(m => m.exercise === 'full' && m.ufStatus === 'single' && s.ceiling.byUf[m.uf]?.[m.month - 1]); }).length;
  await page.locator('#universo summary').click();
  const step = page.locator('.universe-step').filter({ hasText: 'com % do teto da cota confirmada' });
  assert.equal(await step.count(), 1);
  assert.equal(await text(step.locator('strong')), String(ok));
  const note = await text(step.locator('small')), [total, ...parts] = (note.match(/\d+/g) ?? []).map(Number);
  assert.equal(total, s.people.length - ok, note);
  assert.equal(parts.reduce((a, b) => a + b, 0), total, `the reasons add up: ${note}`);
  assert.equal(page.errors.length, 0, page.errors.join('|'));
  await page.close();
});
check('each top-3 card has a pill with the % of the ceiling, or "% não confirmado", only on the expense tabs with all categories', async () => {
  const page = await at(1440), exp = await expectedShares(page), byId = new Map(exp.rows.map(r => [String(r.id), r]));
  assert.ok(exp.rows.length > 3, 'some deputies have a confirmed ceiling');
  for (const tab of ['gastos', 'menos']) {
    await page.locator(`[data-tab=${tab}]`).click();
    const cards = await page.locator('.rank-card').evaluateAll(els => els.map(el => [el.dataset.person, el.querySelector('.ceiling-pill')?.textContent.trim() ?? null, el.querySelector('.ceiling-pill')?.tagName ?? null]));
    const total = tab === 'menos' ? await page.locator('#rankings .bar-row').count() : 3;
    assert.equal(cards.length, Math.min(3, total));
    cards.forEach(([id, pill, tag], i) => {
      const r = byId.get(id);
      assert.equal(pill, r ? `${pct1(r.tenths)} do teto${exp.ceiling.note ? '*' : ''}` : '% não confirmado', `${tab} card ${i + 1} pill`);
      assert.equal(tag, r ? 'BUTTON' : 'SPAN', `${tab} card ${i + 1} pill is clickable only when confirmed`);
    });
  }
  await page.locator('[data-tab=projetos]').click();
  assert.equal(await page.locator('.ceiling-pill').count(), 0, 'no pill on Projetos');
  await page.close();
  const data = await published(), cat = Object.keys(data.categories)[0];
  const filtered = await at(1440, { search: `?categoria=${encodeURIComponent(cat)}` });
  assert.ok(await filtered.locator('.rank-card').count() > 0);
  assert.equal(await filtered.locator('.ceiling-pill').count(), 0, 'no pill with a category filter: the % is only valid for all categories');
  await filtered.close();
});

// The deputies whose pill is a confirmed % on the two expense tabs, with the tab each one is on.
async function pillTargets(page, exp) {
  const out = [];
  for (const tab of ['gastos', 'menos']) {
    await page.locator(`[data-tab=${tab}]`).click();
    for (const id of await page.locator('.rank-card button.ceiling-pill').evaluateAll(els => els.map(el => el.dataset.id))) out.push({ tab, row: exp.rows.find(r => String(r.id) === id) });
  }
  assert.ok(out.length && out.every(t => t.row), 'confirmed pills match the data');
  return out;
}

check('the pill opens the % evidence dialog: subtitle, warning with the count above 100%, counted months, both sums and the division', async () => {
  const page = await at(1440), exp = await expectedShares(page);
  const first = await page.locator('.rank-card .ceiling-pill:is(button)').first();
  const id = await first.getAttribute('data-id'), target = exp.rows.find(r => String(r.id) === id);
  assert.ok(target, 'the first pill is a confirmed %');
  await first.click();
  await page.waitForSelector('#detail[open] .ceiling-table');
  assert.equal(clean(await text(page.locator('#detail .dialog-subtitle'))), 'A porcentagem do teto, passo a passo');
  const warning = clean(await text(page.locator('#detail .ceiling-warning')));
  assert.ok(warning.includes(`Atenção: ${exp.rows.filter(r => r.num > r.den).length} de ${exp.rows.length} deputados comparáveis do país aparecem acima de 100% no ano`), 'warning counts comparable deputies nationwide strictly above 100%');
  assert.match(warning, /adicionais de líderes/); assert.match(warning, /além da cota/); assert.doesNotMatch(warning, /levemente/);
  const rows = await page.locator('#detail .ceiling-table tbody tr').evaluateAll(trs => trs.map(tr => [...tr.children].map(td => td.textContent.trim())));
  assert.equal(rows.length, target.counted.length, 'one row per counted month');
  const foot = await page.locator('#detail .ceiling-table tfoot td').allTextContents();
  assert.equal(clean(foot[0]), reais(target.num)); assert.equal(clean(foot[1]), reais(target.den));
  const body = await text(page.locator('#detail-body'));
  assert.ok(body.includes(`${reais(target.num)} ÷ ${reais(target.den)} × 100`), 'the division is written out');
  assert.ok(body.includes(pct1(target.tenths)), 'the result is the pill %');
  assert.equal(page.errors.length, 0, page.errors.join('|'));
  await page.close();
});

check('% evidence dialog shows the counted months, both sums, the division and the excluded months, matching the data', async () => {
  const page = await at(1440), exp = await expectedShares(page);
  const pills = await pillTargets(page, exp), pick = pills.find(t => t.row.excluded.length) || pills[0], target = pick.row;
  await page.locator(`[data-tab=${pick.tab}]`).click();
  await page.locator(`.rank-card button.ceiling-pill[data-id="${target.id}"]`).click();
  await page.waitForSelector('#detail[open] .ceiling-table');
  const rows = await page.locator('#detail .ceiling-table tbody tr').evaluateAll(trs => trs.map(tr => [...tr.children].map(td => td.textContent.trim())));
  assert.equal(rows.length, target.counted.length, 'one row per counted month');
  target.counted.forEach((m, i) => { assert.equal(rows[i][1], m.uf); assert.equal(clean(rows[i][2]), reais(m.cents)); assert.equal(clean(rows[i][3]), reais(exp.ceiling.byUf[m.uf][m.month - 1])); });
  const foot = await page.locator('#detail .ceiling-table tfoot td').allTextContents();
  assert.equal(clean(foot[0]), reais(target.num)); assert.equal(clean(foot[1]), reais(target.den));
  const body = await text(page.locator('#detail-body'));
  assert.ok(body.includes(`${reais(target.num)} ÷ ${reais(target.den)} × 100`), 'the division is written out');
  assert.ok(body.includes(pct1(target.tenths)), 'the result is the pill %');
  assert.match(body, new RegExp(`${target.excluded.length} (meses|mês) excluídos?|Nenhum mês excluído`));
  for (const m of target.excluded) assert.ok(body.includes(m.noCeiling ? 'sem teto confirmado' : m.exercise === 'partial' ? 'mês parcial' : 'mês em revisão'), 'the reason of each excluded month');
  assert.ok(body.includes('Ato da Mesa nº 270/2023'), 'cites the act');
  assert.equal(await page.locator('#detail [data-action=methodology]').count(), 1);
  await page.locator('#detail [data-action=methodology]').click();
  const method = await text(page.locator('#detail-body'));
  assert.match(method, /% do teto da cota usado/); assert.match(method, /Ato da Mesa nº 43\/2009/); assert.match(method, /Ato da Mesa nº 270\/2023/);
  assert.ok(await page.locator('#detail-body a[href^="https://www2.camara.leg.br/legin/int/atomes/2009/"]').count() > 0, 'the methodology links the source');
  assert.equal(page.errors.length, 0, page.errors.join('|'));
  await page.close();
});

check('the % warning count stays nationwide when a UF filter is active', async () => {
  const page = await at(1440, { search: '?uf=SP' }), exp = await expectedShares(page);
  const pill = page.locator('.rank-card button.ceiling-pill').first();
  assert.ok(await pill.count(), 'a confirmed pill exists in SP');
  await pill.click();
  await page.waitForSelector('#detail[open] .ceiling-warning');
  assert.ok(clean(await text(page.locator('#detail .ceiling-warning'))).includes(`Atenção: ${exp.rows.filter(r => r.num > r.den).length} de ${exp.rows.length} deputados comparáveis do país`), 'same national count under ?uf=SP');
  assert.equal(page.errors.length, 0, page.errors.join('|'));
  await page.close();
});

check('the % numerator is the exact sum of the raw records of the counted months', async () => {
  const page = await at(1440), exp = await expectedShares(page);
  for (const { row: target } of await pillTargets(page, exp)) {
    const sum = await page.evaluate(async ([id, months]) => { const m = await (await fetch('/manifest.json')).json(), r = await (await fetch(`/${m.base}/deputados/${id}/despesas.json`)).json(); return r.filter(x => months.includes(x.month)).reduce((n, x) => n + x.cents, 0); }, [target.id, target.counted.map(m => m.month)]);
    assert.equal(BigInt(sum), target.num);
  }
  await page.close();
});

check('static pages load at their own URLs and the footer links reach them', async () => {
  const pages = [['sobre', 'Sobre o Clareia'], ['correcoes', 'Correções'], ['metodologia', 'Metodologia']];
  for (const [route, heading] of pages) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // The home hero must never be drawn on the way to a text page (#327).
    await page.addInitScript(() => { window.__homeFlash = false; new MutationObserver(() => { if (document.querySelector('.editorial-title')) window.__homeFlash = true; }).observe(document, { childList: true, subtree: true }); });
    await page.goto(`${base}/${route}`);
    await page.waitForSelector('main.text-page h1');
    assert.equal(clean(await page.locator('#main h1').innerText()), heading, route);
    assert.equal(await page.evaluate(() => window.__homeFlash), false, `${route} drew the home first`);
    assert.match(await page.title(), / \| Clareia$/, route);
    assert.deepEqual(errors, [], `${route} errors`);
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base);
  await page.waitForSelector('.footer');
  for (const [route, heading] of pages) {
    await page.locator(`.footer a[href="/${route}"]`).click();
    await page.waitForSelector('main.text-page h1');
    assert.equal(new URL(page.url()).pathname, `/${route}`);
    assert.equal(clean(await page.locator('#main h1').innerText()), heading, `footer to ${route}`);
    await page.goto(base);
    await page.waitForSelector('.footer');
  }
  await page.close();
});

check('the apoie page loads at its own URL, shows the Pix key and a 44px copy button, and the footer links to it', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/apoie`);
  await page.waitForSelector('.site #main h1');
  assert.equal(clean(await page.locator('#main h1').innerText()), 'Apoie o Clareia');
  assert.equal(await page.title(), 'Apoie o Clareia');
  assert.equal(clean(await page.locator('#pix-key').innerText()), '2d7bdf6b-c690-4dbb-be13-1eef6ece48d1');
  const box = await page.locator('[data-action="copy-pix"]').boundingBox();
  assert.ok(box.height >= 44 && box.width >= 44, `copy button ${box.width}x${box.height}`);
  await page.locator('[data-action="copy-pix"]').click();
  await page.waitForFunction(() => document.querySelector('[data-action="copy-pix"]').textContent === 'Chave copiada' || String(getSelection()).includes('2d7bdf6b-c690-4dbb-be13-1eef6ece48d1'));
  assert.deepEqual(errors, [], 'apoie errors');
  await page.goto(base);
  await page.waitForSelector('.footer');
  await page.locator('.footer a[href="/apoie"]').click();
  await page.waitForSelector('#pix-key');
  assert.equal(new URL(page.url()).pathname, '/apoie');
  await page.close();
});

check('the open data page links every download, shows each SHA-256 and documents every record field', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.waitForSelector('.footer');
  await page.locator('.footer a[href="/dados-abertos"]').click();
  await page.waitForFunction(() => document.querySelector('main.text-page h1')?.innerText.trim() === 'Dados abertos');
  assert.equal(new URL(page.url()).pathname, '/dados-abertos');
  assert.equal(clean(await page.locator('#main h1').innerText()), 'Dados abertos');
  await page.waitForSelector('.doc-table a[download]');
  const { manifest, sample, indexSha } = await page.evaluate(async () => {
    const m = await (await fetch('/manifest.json')).json(), open = await (await fetch(`/${m.base}/dados-abertos.json`)).json();
    const ids = (await (await fetch(`/${m.base}/index.json`)).json()).scope.ids;
    let rows = [];
    for (const id of ids) { rows = await (await fetch(`/${m.base}/deputados/${id}/despesas.json`)).json().catch(() => []); if (rows.length) break; }
    const bytes = await (await fetch(`/${m.base}/index.json`)).arrayBuffer(), digest = await crypto.subtle.digest('SHA-256', bytes);
    return { manifest: { ...open, base: m.base }, sample: rows, indexSha: [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('') };
  });
  assert.ok(manifest.files.some(f => f.kind === 'month'), 'monthly files listed');
  assert.equal(indexSha, manifest.files.find(f => f.name === 'index.json').sha256, 'index.json matches its SHA-256');
  const hrefs = await page.locator('.doc-table a[download]').evaluateAll(links => links.map(a => a.getAttribute('href')));
  assert.deepEqual(hrefs.sort(), manifest.files.map(f => `/${manifest.base}/${f.path}`).sort());
  const text = await page.locator('#main').innerText();
  for (const f of manifest.files) {
    const response = await page.request.get(`${base}/${manifest.base}/${f.path}`);
    assert.equal(response.status(), 200, f.name);
    assert.equal((await response.body()).length, f.bytes, `${f.name} size`);
    assert.ok(text.includes(f.sha256), `${f.name} SHA-256 shown`);
  }
  assert.deepEqual(errors, []);
  needCase(sample.length > 0, 'the published sample has a deputy with expense records');
  const fields = new Set(sample.flatMap(r => [...Object.keys(r), ...Object.keys(r.source).map(k => `source.${k}`)]).filter(k => k !== 'source'));
  const listed = new Set(await page.locator('.doc-table code').allInnerTexts());
  for (const field of fields) assert.ok(listed.has(field), `dictionary lists ${field}`);
  await page.close();
});

check('the record detail shows the possible-duplicate line only for a flagged record', async () => {
  const open = async flag => {
    const page = await at(1440, { before: flag ? page => page.route(/despesas\.json/, async route => { const res = await route.fetch(), rows = await res.json(); await route.fulfill({ response: res, json: Array.isArray(rows) ? rows.map(r => ({ ...r, duplicateFlag: 'possible' })) : rows }); }) : undefined });
    await page.locator('.bar-row').first().click();
    await page.waitForSelector('#detail[open]');
    await page.locator('#detail [data-action=records]').click();
    await page.locator('#detail .record-row').first().click();
    await page.waitForFunction(() => document.querySelector('#detail-title').textContent === 'O registro por trás do valor');
    return clean(await page.locator('#detail').innerText());
  };
  const line = 'Possível duplicidade: a fonte traz outro lançamento com o mesmo documento e valor. Somamos todos, como a Câmara.';
  assert.ok((await open(true)).includes(line), 'flagged record shows the line');
  assert.ok(!(await open(false)).includes('Possível duplicidade'), 'an unflagged record does not');
});

check('a restitution and an unexplained gap show on the record row and in its detail, and only there', async () => {
  const open = async mark => {
    const page = await at(1440, { before: mark ? page => page.route(/despesas.json/, async route => { const res = await route.fetch(), rows = await res.json(); await route.fulfill({ response: res, json: Array.isArray(rows) ? rows.map(r => ({ ...r, ...mark })) : rows }); }) : undefined });
    await page.locator('.bar-row').first().click();
    await page.waitForSelector('#detail[open]');
    await page.locator('#detail [data-action=records]').click();
    const row = clean(await page.locator('#detail .record-row').first().innerText());
    await page.locator('#detail .record-row').first().click();
    await page.waitForFunction(() => document.querySelector('#detail-title').textContent === 'O registro por trás do valor');
    const detail = clean(await page.locator('#detail').innerText());
    assert.deepEqual(page.errors, []);
    await page.close();
    return { row, detail };
  };
  const returned = await open({ restitutionCents: 123456 });
  assert.ok(returned.row.includes('R$ 1.234,56 devolvidos à Câmara'), 'row shows the returned value');
  assert.ok(returned.detail.includes('R$ 1.234,56 devolvidos à Câmara neste documento'), 'detail shows the returned value');
  const gap = await open({ financialBasis: 'unexplained-document-gap', documentGapCents: 9860 });
  assert.ok(gap.row.includes('Aviso do Clareia: faltam R$ 98,60 para fechar com o valor do documento'), 'row shows the notice with the amount');
  assert.ok(gap.detail.includes('Aviso do Clareia: faltam R$ 98,60 para os lançamentos deste documento fecharem com o valor do documento menos a glosa'), 'detail shows the notice with the amount');
  const plain = await open({ restitutionCents: undefined, financialBasis: undefined, documentGapCents: undefined });
  for (const part of [plain.row, plain.detail]) assert.ok(!part.includes('devolvidos à Câmara') && !part.includes('Aviso do Clareia'), 'an unmarked record shows neither');
});

check('phone: tapping an example question answers it and amounts clear their bars', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await page.goto(base);
    await page.waitForSelector('.full-portal');
    await page.locator('#query').tap();
    const example = page.locator('#search-examples:not([hidden]) button').first();
    await example.waitFor();
    await example.tap();
    await page.locator('.answer[aria-label="Resultado da investigação"] .answer-row').first().waitFor({ timeout: 5000 });
    // Measured in one frame: the answer scrolls into view while it is read.
    const overlaps = await page.locator('.answer-row').evaluateAll(rows => rows.filter(row => { const a = row.querySelector('strong').getBoundingClientRect(), t = row.querySelector('.track').getBoundingClientRect(); return a.bottom > t.top + 1 && a.right > t.left + 1; }).length);
    assert.equal(overlaps, 0, 'no amount overlaps its bar');
  } finally { await context.close(); }
});

check('year switch', async () => {
  const manifest = await (await fetch(`${base}/manifest.json`)).json();
  needCase((manifest.years || []).length > 1, 'only one published year');
  const def = String(manifest.defaultYear), other = manifest.years.find(y => String(y.year) !== def), otherYear = String(other.year);
  const otherBase = `${base}/${manifest.base}/${otherYear}`;
  const otherSummary = await (await fetch(`${otherBase}/summary.json`)).json();
  const copyInit = () => { navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.__copied = text; } }, configurable: true }); };
  let page = await at(1440);
  assert.equal(await page.locator('select[data-year-select]').first().inputValue(), def, 'selector starts on the default year');
  assert.ok(await page.locator('select[data-year-select] option').count() >= manifest.years.length, 'selector lists every year');
  await page.close();
  page = await at(1440, { search: `?ano=${otherYear}`, init: copyInit });
  assert.equal(await page.locator('select[data-year-select]').first().inputValue(), otherYear, 'the URL year is selected');
  if (other.partial) {
    assert.match(await page.locator('select[data-year-select] option:checked').first().innerText(), /\(parcial\)$/, 'the selector names the partial year');
    assert.equal(await page.locator('.metric-toggle [aria-pressed=true]').first().innerText(), 'Total', 'a partial year opens on Total, like every year');
  }
  if (otherSummary.ceiling) assert.ok(await page.locator('.ceiling-pill:not(.is-muted)').count() > 0, 'the other year shows its ceiling percentage');
  else assert.equal(await page.locator('.ceiling-pill:not(.is-muted)').count(), 0, 'no ceiling percentage in a year without a ceiling');
  assert.equal(await page.locator('#scope-chip').isVisible(), false, 'the default metric of a partial year is not shown as a filter to clear');
  await page.locator('.metric-toggle button[aria-pressed=false]').first().click();
  assert.equal(new URL(page.url()).searchParams.get('ano'), otherYear, 'a filter change keeps ano');
  await page.close();
  const otherIndex = await (await fetch(`${otherBase}/index.json`)).json(), absent = new Set(otherIndex.withoutData || []);
  const person = otherIndex.people.find(p => otherIndex.scope.ids.includes(p.id) && !absent.has(p.id)), slug = person.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  page = await at(1440, { search: `deputado/${person.id}-${slug}?ano=${otherYear}`, init: copyInit });
  await page.waitForSelector('#detail[open] [data-action="copy-link"]');
  assert.equal(await page.locator('#detail [data-action="share-image"]').count(), 0, 'no share image outside the default year');
  await page.locator('#detail [data-action="copy-link"]').click();
  await page.waitForFunction(() => window.__copied);
  assert.equal(new URL(await page.evaluate(() => window.__copied)).searchParams.get('ano'), otherYear, 'copied profile link keeps ano');
  assert.equal(new URL(page.url()).searchParams.get('ano'), otherYear, 'the profile URL keeps ano');
  await page.close();
  page = await at(1440, { search: '?ano=1999' });
  assert.equal(await page.locator('select[data-year-select]').first().inputValue(), def, 'an unknown year falls back to the default');
  await page.close();
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}/dados-abertos?ano=${otherYear}`);
  await page.waitForSelector('.doc-year-links a');
  const yearLinks = await page.locator('.doc-year-links a').evaluateAll(links => links.map(a => a.getAttribute('href')));
  assert.ok(yearLinks.some(href => new URL(href, 'http://x').searchParams.get('ano') === def), 'the open-data link to the default year names it');
  await page.close();
});

check('shared link carries the publication id and a stale id shows a note', async () => {
  const current = (await (await fetch(`${base}/manifest.json`)).json()).base.split('/').pop();
  let page = await at(1440, { search: '?v=stale-id' });
  const note = page.locator('[data-version-note]');
  assert.equal(await note.count(), 1, 'a stale id shows the version note');
  assert.ok((await note.innerText()).includes('Os dados foram atualizados desde este link'), 'the note says the data was updated');
  assert.equal(await note.locator('a').getAttribute('href'), '/correcoes', 'the note links to the corrections');
  await page.close();
  page = await at(1440, { search: '?v=' + current });
  assert.equal(await page.locator('[data-version-note]').count(), 0, 'the current id shows no note');
  await page.close();
  page = await at(1440);
  assert.equal(await page.locator('[data-version-note]').count(), 0, 'no id shows no note');
  await page.close();
  const data = await published();
  const person = data.people[0], slug = person.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const copyInit = () => { navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.__copied = text; } }, configurable: true }); };
  page = await at(1440, { search: `deputado/${person.id}-${slug}`, init: copyInit });
  await page.waitForSelector('#detail[open] [data-action="copy-link"]');
  await page.locator('#detail [data-action="copy-link"]').click();
  await page.waitForFunction(() => window.__copied);
  assert.equal(new URL(await page.evaluate(() => window.__copied)).searchParams.get('v'), current, 'the copied profile link carries the publication id');
  await page.close();
});

// A site with four expense years, stubbed on top of the published build: the default year plus three older partial ones.
// Older folders are served from the default year's files, so no real 2023/2024 data is needed.
check('year selector with four years', async () => {
  const real = await (await fetch(`${base}/manifest.json`)).json();
  const def = real.defaultYear;
  const years = [def, def - 1, def - 2, def - 3];
  const defEntry = (real.years || []).find(y => y.year === def) || { year: def, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
  const stubManifest = {
    ...real,
    years: years.map(year => year === def ? defEntry : { year, months: [1, 2, 3], partial: true }),
  };

  const data = await published();
  const gapPerson = data.people[0];
  needCase(gapPerson, 'the published data has at least one deputy with data');
  const gapId = gapPerson.id;
  const gapYear = def - 2;
  const copyPerson = data.people.find(p => p.id !== gapId) || gapPerson;
  const slugOf = name => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const gapSlug = slugOf(gapPerson.name);
  const copySlug = slugOf(copyPerson.name);

  const copyInit = () => {
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.__copied = text; } }, configurable: true });
  };
  const folderRe = new RegExp(`/${real.base}/(\\d{4})/(.*)$`);
  const before = async page => {
    await page.route('**/manifest.json', route => route.fulfill({ json: stubManifest }));
    await page.route(folderRe, async route => {
      const [, yearStr, rest] = new URL(route.request().url()).pathname.match(folderRe);
      const res = await page.request.get(`${base}/${real.base}/${rest}`);
      if (rest === 'index.json') {
        const json = await res.json();
        const year = Number(yearStr);
        json.scope = { ...json.scope, year, months: [1, 2, 3] };
        if (year === gapYear) json.scope.ids = json.scope.ids.filter(id => id !== gapId);
        await route.fulfill({ response: res, json });
        return;
      }
      await route.fulfill({ response: res, body: await res.body() });
    });
  };

  for (const width of [1440, 390]) {
    const page = await at(width, { before, init: copyInit });
    const select = page.locator('select[data-year-select]').first();
    assert.equal(await select.locator('option').count(), 4, `four year options at ${width}`);
    assert.equal(await select.inputValue(), String(def), `default year selected at ${width}`);
    assert.ok(await select.isVisible(), `year select visible at ${width}`);
    const box = await select.evaluate(el => ({
      right: el.getBoundingClientRect().right,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    assert.ok(box.right <= box.innerWidth, `year select fits in viewport at ${width} (${box.right} <= ${box.innerWidth})`);
    assert.ok(box.scrollWidth <= box.innerWidth, `no horizontal scroll at ${width} (${box.scrollWidth} <= ${box.innerWidth})`);

    for (const year of years.filter(y => y !== def)) {
      await Promise.all([
        page.waitForEvent('domcontentloaded'),
        select.selectOption(String(year)),
      ]);
      await page.waitForSelector('.full-portal');
      assert.equal(new URL(page.url()).searchParams.get('ano'), String(year), `URL has ano=${year} at ${width}`);
      assert.equal(await select.inputValue(), String(year), `select shows ${year} at ${width}`);
      assert.equal(await select.locator('option').count(), 4, `four options remain in ${year} at ${width}`);
    }

    await Promise.all([
      page.waitForEvent('domcontentloaded'),
      select.selectOption(String(def)),
    ]);
    await page.waitForSelector('.full-portal');
    assert.equal(new URL(page.url()).searchParams.has('ano'), false, `ano removed for default year at ${width}`);
    assert.equal(await select.inputValue(), String(def), `select shows default year again at ${width}`);
    assert.deepEqual(page.errors, [], `errors at ${width}`);
    await page.close();
  }

  for (const year of years.filter(y => y !== def)) {
    const page = await at(1440, { before, init: copyInit, search: `deputado/${copyPerson.id}-${copySlug}?ano=${year}` });
    await page.waitForSelector('#detail[open] [data-action="copy-link"]');
    await page.locator('#detail [data-action="copy-link"]').click();
    await page.waitForFunction(() => window.__copied);
    assert.equal(new URL(await page.evaluate(() => window.__copied)).searchParams.get('ano'), String(year), `copied link keeps ano=${year}`);
    assert.equal(new URL(page.url()).searchParams.get('ano'), String(year), `profile URL keeps ano=${year}`);
    assert.deepEqual(page.errors, [], `profile errors for ${year}`);
    await page.close();
  }

  {
    const page = await at(1440, { before, search: `deputado/${gapId}-${gapSlug}?ano=${gapYear}` });
    await page.waitForSelector('#detail[open]');
    const title = `${gapPerson.name}: sem dados em ${gapYear}`;
    assert.equal(await text(page.locator('#detail-title')), title);
    assert.equal(await page.title(), `${title} | Clareia`);
    for (const y of years.filter(y => y !== gapYear)) {
      const link = page.locator('#detail a', { hasText: `Ver em ${y}` });
      assert.equal(await link.count(), 1, `link "Ver em ${y}" present`);
      const url = new URL(await link.getAttribute('href'), base);
      assert.equal(url.pathname, `/deputado/${gapId}-${gapSlug}`);
      if (y === def) assert.equal(url.searchParams.has('ano'), false, 'default-year link has no ano');
      else assert.equal(url.searchParams.get('ano'), String(y), `link for ${y} has ano=${y}`);
    }
    assert.deepEqual(page.errors, [], 'gap-year dialog errors');
    await page.close();
  }

  {
    const profile = `deputado/${gapId}-${gapSlug}`;
    const page = await at(1440, { search: profile, before: async page => {
      await before(page);
      await page.route(`${base}/${real.base}/index.json`, async route => {
        const response = await route.fetch(), json = await response.json();
        json.withoutData = [...(json.withoutData || []), gapId];
        await route.fulfill({ response, json });
      });
    } });
    await page.waitForURL(url => url.pathname === `/${profile}` && url.searchParams.get('ano') === String(def - 1));
    await page.waitForSelector('#detail[open] .profile-head');
    assert.equal(await page.title(), `${gapPerson.name} | Clareia`);
    assert.deepEqual(page.errors, [], 'bare deputy profile errors');
    await page.close();
  }

  {
    const search = `deputado/999999999?ano=${def - 1}`;
    const page = await at(1440, {
      search,
      before: async page => {
        await before(page);
        // The Worker serves the shell with a 404 here, which Chromium logs as an error.
        await page.route(`${base}/${search}`, async route => {
          const response = await route.fetch({ url: `${base}/` });
          await route.fulfill({ response, status: 200 });
        });
      },
    });
    await page.waitForSelector('#detail[open]');
    const dialogText = clean(await page.locator('#detail').innerText());
    assert.ok(dialogText.includes('Deputado(a) não encontrado(a)'), `not-found dialog: ${dialogText}`);
    assert.deepEqual(page.errors, [], 'not-found dialog errors');
    await page.close();
  }
});

check('provisional months mark the chart, profile and year label without changing totals', async () => {
  const NOTE = 'pode aumentar: a Câmara aceita comprovantes até 90 dias depois';
  const real = await (await fetch(`${base}/manifest.json`)).json();
  const def = real.defaultYear;
  const years = [def, def - 1, def - 2, def - 3];
  const defEntry = (real.years || []).find(y => y.year === def) || { year: def, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], partial: false };
  const partialYear = def - 1;
  // June 15 is > 90 days after Feb 28/29 and < 90 days after Mar 31, so only March is provisional.
  const partialCollectedAt = `${partialYear}-06-15T12:00:00Z`;
  const stubManifest = {
    ...real,
    years: years.map(year => year === def ? defEntry : { year, months: [1, 2, 3], partial: true, collectedAt: `${year}-06-15T12:00:00Z` }),
  };

  const data = await published();
  const summaryById = new Map(data.summary.people.map(q => [q.id, q]));
  const profilePerson = data.people.find(p => p.records.some(r => r.month <= 3)) || data.people[0];
  needCase(profilePerson, 'the published data has a deputy with records');
  const slugOf = name => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const monthTotals = [1, 2, 3].map(m => data.people.filter(p => !summaryById.get(p.id)?.noExercise).reduce((n, p) => n + p.records.filter(r => r.month === m).reduce((s, r) => s + r.cents, 0), 0));
  const total = monthTotals.reduce((a, b) => a + b, 0);
  const personTotal = profilePerson.records.filter(r => r.month <= 3).reduce((n, r) => n + r.cents, 0);

  const folderRe = new RegExp(`/${real.base}/(\\d{4})/(.*)$`);
  const partialBefore = async page => {
    await page.route('**/manifest.json', route => route.fulfill({ json: stubManifest }));
    await page.route(folderRe, async route => {
      const [, yearStr, rest] = new URL(route.request().url()).pathname.match(folderRe);
      const res = await page.request.get(`${base}/${real.base}/${rest}`);
      if (rest === 'index.json') {
        const json = await res.json();
        json.scope = { ...json.scope, year: Number(yearStr), months: [1, 2, 3] };
        json.collectedAt = partialCollectedAt;
        await route.fulfill({ response: res, json });
        return;
      }
      if (rest === 'fornecedores.json') {
        const json = await res.json();
        for (const id of Object.keys(json.people)) json.people[id] = json.people[id].filter(row => row[0] <= 3);
        await route.fulfill({ response: res, json });
        return;
      }
      await route.fulfill({ response: res, body: await res.body() });
    });
  };

  {
    const page = await at(1440, { before: partialBefore, search: `?ano=${partialYear}` });
    assert.equal(await page.locator('.year-partial').count(), 0, 'four years keeps .year-partial hidden');
    const select = page.locator('select[data-year-select]').first();
    const title = await select.getAttribute('title');
    assert.ok(title && title.includes('parcial') && title.includes(`provisório: ${NOTE}`), `select title: ${title}`);
    assert.match(await select.locator('option:checked').innerText(), /\(parcial\)$/, 'option text stays (parcial)');

    const bars = await page.locator('.p-mini-bars button').evaluateAll(bs => bs.map(b => ({
      month: Number(b.dataset.pMonth),
      aria: b.getAttribute('aria-label'),
      title: b.getAttribute('title'),
      mark: b.querySelector('.bar-provisional')?.textContent.trim() || null,
    })));
    assert.deepEqual(bars.map(b => b.month), [1, 2, 3], 'three monthly bars');
    bars.forEach((b, i) => {
      assert.ok(b.aria.includes(brl(monthTotals[i])), `bar ${b.month} aria-label keeps stub total: ${b.aria}`);
      if (b.month === 3) {
        assert.ok(b.aria.includes('provisório'), `bar 3 aria-label has provisório: ${b.aria}`);
        assert.equal(b.title, NOTE, 'bar 3 title has the note');
        assert.equal(b.mark, 'provisório', 'bar 3 shows the provisório mark');
      } else {
        assert.ok(!b.aria.includes('provisório'), `bar ${b.month} is not provisional: ${b.aria}`);
        assert.equal(b.title, null, `bar ${b.month} has no title`);
        assert.equal(b.mark, null, `bar ${b.month} has no provisional mark`);
      }
    });
    assert.ok(clean(await page.locator('[data-p-summary=expenses]').getAttribute('aria-label')).startsWith(clean(brlCompact(total))), 'panorama total matches stub');
    assert.equal(clean(await page.locator('.donut-hole strong').innerText()), clean(brlCompact(total)), 'donut total matches stub');
    assert.deepEqual(page.errors, [], 'partial provisional page errors');
    await page.close();
  }

  for (const width of [1440, 390]) {
    const page = await at(width, { before: partialBefore, search: `deputado/${profilePerson.id}-${slugOf(profilePerson.name)}?ano=${partialYear}` });
    await page.waitForSelector('#detail[open] .provisional-section');
    const sec = clean(await page.locator('#detail .provisional-section').innerText());
    assert.ok(sec.includes('Março: provisório'), `profile section lists Março at ${width}: ${sec}`);
    assert.ok(sec.includes(NOTE), `profile section has the note at ${width}: ${sec}`);
    assert.ok(!sec.includes('Janeiro') && !sec.includes('Fevereiro'), `only March listed at ${width}: ${sec}`);
    assert.ok(!sec.includes('R$'), `no amounts in provisional section at ${width}: ${sec}`);
    const body = clean(await page.locator('#detail-body').innerText());
    assert.ok(body.includes(clean(brl(personTotal))), `profile total matches stub ${brl(personTotal)} at ${width}`);
    assert.deepEqual(page.errors, [], `partial provisional profile errors at ${width}`);
    await page.close();
  }

  // Full 12-month year with a zero-valued provisional December: title shows even when partial is false, and the zero bar is drawn.
  {
    const fullCollectedAt = `${def + 1}-03-05T12:00:00Z`;
    const fullManifest = {
      ...real,
      years: years.map(year => year === def ? { ...defEntry, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], partial: false, collectedAt: fullCollectedAt } : { year, months: [1, 2, 3], partial: true }),
    };
    const fullBefore = async page => {
      await page.route('**/manifest.json', route => route.fulfill({ json: fullManifest }));
      await page.route('**/index.json', async route => {
        if (/\/(?:votacoes|senadores|share)\/index\.json(?:$|\?)/.test(route.request().url())) return route.fallback();
        const res = await route.fetch(), json = await res.json();
        json.scope = { ...json.scope, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
        json.collectedAt = fullCollectedAt;
        await route.fulfill({ response: res, json });
      });
      await page.route('**/fornecedores.json', async route => {
        const res = await route.fetch(), json = await res.json();
        for (const id of Object.keys(json.people)) json.people[id] = json.people[id].filter(row => row[0] !== 12);
        await route.fulfill({ response: res, json });
      });
    };
    const page = await at(1440, { before: fullBefore });
    assert.equal(await page.locator('.year-partial').count(), 0, 'four years keeps .year-partial hidden');
    const select = page.locator('select[data-year-select]').first();
    assert.equal(await select.getAttribute('title'), `provisório: ${NOTE}`, 'full year select title carries provisional note');
    assert.equal(clean(await select.locator('option:checked').innerText()), String(def), 'full year option has no (parcial)');
    const bars = await page.locator('.p-mini-bars button').evaluateAll(bs => bs.map(b => ({
      month: Number(b.dataset.pMonth),
      aria: b.getAttribute('aria-label'),
      title: b.getAttribute('title'),
      value: b.querySelector('.bar-value')?.textContent.replace(/\s+/g, ' ').trim() || '',
      barHeight: b.querySelector(':scope > span')?.getBoundingClientRect().height || 0,
      mark: b.querySelector('.bar-provisional')?.textContent.trim() || null,
    })));
    assert.equal(bars.length, 12, 'all 12 bars drawn');
    assert.deepEqual(bars.filter(b => b.mark).map(b => b.month), [12], 'only December is marked provisional');
    const dec = bars[11];
    assert.ok(dec.barHeight >= 2, `zero-valued provisional bar is drawn (height ${dec.barHeight})`);
    assert.equal(dec.value, shortValue(0), `zero-valued provisional bar displays 0: ${dec.value}`);
    assert.ok(dec.aria.includes(brl(0)) && dec.aria.includes('provisório'), `December aria-label has R$ 0,00 and provisório: ${dec.aria}`);
    assert.equal(dec.title, NOTE, 'December title has the note');
    assert.deepEqual(page.errors, [], 'full provisional year errors');
    await page.close();
  }

  // Adjacent provisional marks on a 12-month chart stay separate and inside the viewport on desktop and mobile.
  {
    const adjCollectedAt = `${def + 1}-01-15T12:00:00Z`;
    const adjManifest = {
      ...real,
      years: years.map(year => year === def ? { ...defEntry, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], partial: false, collectedAt: adjCollectedAt } : { year, months: [1, 2, 3], partial: true }),
    };
    const adjBefore = async page => {
      await page.route('**/manifest.json', route => route.fulfill({ json: adjManifest }));
      await page.route('**/index.json', async route => {
        if (/\/(?:votacoes|senadores|share)\/index\.json(?:$|\?)/.test(route.request().url())) return route.fallback();
        const res = await route.fetch(), json = await res.json();
        json.scope = { ...json.scope, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
        json.collectedAt = adjCollectedAt;
        await route.fulfill({ response: res, json });
      });
    };
    for (const width of [1440, 390]) {
      const page = await at(width, { before: adjBefore });
      const info = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        marks: [...document.querySelectorAll('.p-mini-bars .bar-provisional')].map(el => {
          const r = el.getBoundingClientRect();
          return { month: Number(el.closest('button').dataset.pMonth), left: r.left, right: r.right, width: r.width, height: r.height };
        }),
      }));
      assert.deepEqual(info.marks.map(m => m.month), [10, 11, 12], `Oct-Dec provisional at ${width}`);
      assert.ok(info.scrollWidth <= info.innerWidth, `no horizontal scroll with adjacent provisional marks at ${width}`);
      info.marks.forEach((m, i) => {
        assert.ok(m.left >= 0 && m.right <= info.innerWidth + 0.5, `provisional mark ${m.month} inside viewport at ${width}`);
        if (i > 0) assert.ok(m.left >= info.marks[i - 1].right - 0.5, `provisional marks ${info.marks[i - 1].month} and ${m.month} do not overlap at ${width}`);
      });
      assert.deepEqual(page.errors, [], `adjacent provisional marks errors at ${width}`);
      await page.close();
    }
  }
});

check('senators switch, ranking, profile and non-blocking route at 1440 and 390', async () => {
  const manifest = await (await fetch(`${base}/manifest.json`)).json();
  needCase(manifest.senators === true, 'the built site has no senadores/ published');
  const idxRes = await fetch(`${base}/senadores/index.json`);
  assert.ok(idxRes.ok, `manifest.senators is true but /senadores/index.json returned ${idxRes.status}`);
  const sIndex = await idxRes.json();
  const defYear = String(manifest.defaultYear || '');
  const yearEntry = Array.isArray(sIndex.years) ? (sIndex.years.find(y => String(y.year) === defYear) || sIndex.years[0]) : null;
  assert.ok(yearEntry, 'senadores/index.json advertises no years');
  const yearRes = await fetch(`${base}/senadores/${yearEntry.file}`);
  assert.ok(yearRes.ok, `senadores/index.json advertises ${yearEntry.file} but fetch returned ${yearRes.status}`);
  const yearData = await yearRes.json();
  assert.ok(
    Array.isArray(yearData.senators) && yearData.senators.every(s => Array.isArray(s.ceiling) && Number.isSafeInteger(s.unassignedCents)),
    `senadores/${yearEntry.file} lacks ceiling data; rebuild, audit and activate the senators publication`,
  );
  const isCoveredSenatorYear = y => Number.isInteger(y) && y >= 2023 && y <= 2025;
  const coveredYear = isCoveredSenatorYear(yearEntry.year);
  if (coveredYear) {
    assert.ok(
      yearData.senators.some(s => s.ceiling.some(c => c.monthsWithCeiling > 0 && c.ceilingCents > 0)),
      `covered senator year ${yearEntry.year} must include seats with ceiling`,
    );
  }
  const firstNamed = Array.isArray(yearData.senators) ? yearData.senators.find(s => typeof s.name === 'string' && s.name.trim()) : null;
  needCase(Boolean(firstNamed), 'senators year data has a named senator');

  for (const width of [1440, 390]) {
    const page = await at(width);
    try {
      assert.ok(await page.locator('#rankings .rank-head .house-switch').isVisible(), `house switch visible beside the ranking tabs at ${width}`);
      assert.equal(await page.locator('.house-switch [data-house=camara]').getAttribute('aria-pressed'), 'true', `Câmara selected by default at ${width}`);
      assert.equal(await page.locator('.house-switch [data-house=senado]').getAttribute('aria-pressed'), 'false', `Senado not selected by default at ${width}`);

      if (String(yearEntry.year) !== defYear) {
        await page.goto(`${base}/?ano=${yearEntry.year}`);
        await page.waitForSelector('.house-switch');
      }
      const senadoBtn = page.locator('.house-switch [data-house=senado]');
      await senadoBtn.focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('#rankings .bar-row, #rankings .rank-card');
      assert.equal(await page.locator('.house-switch [data-house=senado]').getAttribute('aria-pressed'), 'true', `Senado selected at ${width}`);
      assert.equal(await page.evaluate(() => document.activeElement?.dataset?.house), 'senado', `keyboard focus stays on Senado after load at ${width}`);
      assert.equal(await page.evaluate(() => new URLSearchParams(location.search).get('casa')), 'senado', `URL carries casa=senado at ${width}`);
      for (const sel of ['.search-wrap', '.editorial-search-examples', '.header-search']) {
        assert.ok(await page.locator(sel).isHidden(), `${sel} hidden in Senado view at ${width}`);
      }

      const visibleText = clean(await page.evaluate(() => document.body.innerText));
      assert.ok(!visibleText.includes('Não exibimos porcentagem do teto'), `old no-ceiling copy gone in Senado view at ${width}`);
      for (const card of await page.locator('#rankings .rank-card').all()) {
        const person = await card.getAttribute('data-person');
        const senator = yearData.senators.find(s => `sen-${s.senatorId}` === person);
        assert.ok(senator, `senator ranking card ${person} at ${width}`);
        const hasCeiling = senator.ceiling.some(c => c.monthsWithCeiling > 0 && c.ceilingCents > 0);
        assert.equal(await card.locator('.ceiling-pill').count(), Number(hasCeiling), `seat ceiling pill for ${person} at ${width}`);
      }
      if (coveredYear) {
        assert.ok(await page.locator('#senator-ceiling .senator-ceiling-row').count() > 0, `senators ceiling ranking required for covered year ${yearEntry.year} at ${width}`);
      } else {
        assert.equal(await page.locator('#senator-ceiling').count(), 0, `no senators ceiling section for uncovered year ${yearEntry.year} at ${width}`);
      }
      for (const id of ['atlas', 'projetos', 'votacoes', 'presenca']) {
        assert.ok(await page.locator(`#${id}`).isHidden(), `#${id} hidden for senators at ${width}`);
      }

      if (width === 390) {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no horizontal overflow at 390 in Senado ranking');
      }

      const metrics = page.locator('#rankings .metric-toggle');
      await metrics.locator('[data-metric=mensal]').click();
      await page.waitForSelector('#rankings .bar-row, #rankings .empty-state');
      assert.equal(await metrics.locator('[data-metric=mensal]').getAttribute('aria-pressed'), 'true', `monthly metric selected at ${width}`);
      await metrics.locator('[data-metric=total]').click();
      await page.waitForSelector('#rankings [data-action=senator-profile]');

      await page.locator('#rankings [data-action=senator-profile]').first().click();
      await page.waitForSelector('#detail[open] .senator-months');
      assert.ok(await page.locator('#detail .senator-month-row').count() > 0, `exercise months listed in senator profile at ${width}`);
      assert.match(await page.evaluate(() => location.pathname), /^\/senador\/\d+-/, `URL updated to /senador/ at ${width}`);
      if (width === 390) {
        const overflow = await page.evaluate(() => {
          const d = document.querySelector('#detail');
          return { page: document.documentElement.scrollWidth > window.innerWidth, dialog: d.scrollWidth > d.clientWidth };
        });
        assert.equal(overflow.page, false, 'no page horizontal overflow at 390 with senator profile');
        assert.equal(overflow.dialog, false, 'no dialog horizontal overflow at 390 in senator profile');
      }
      const senator = await text(page.locator('#detail .profile-head h3'));
      const profilePath = new URL(page.url()).pathname;
      await page.locator('#detail [data-p-follow]').click();
      await page.keyboard.press('Escape');
      const saved = page.locator(`#home-following a[href^="${profilePath}"]`);
      await saved.waitFor();
      assert.equal(await text(saved.locator('strong')), senator);
      await page.goto(`${base}/${yearEntry.year === defYear ? '' : `?ano=${yearEntry.year}`}`);
      await saved.waitFor();
      assert.equal(await text(saved.locator('strong')), senator, 'saved senator is shown on the Câmara home');
      assert.deepEqual(page.errors, [], `no JS errors in Senado flow at ${width}`);
    } finally {
      await page.close();
    }
  }

  const slug = firstNamed.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const yearParam = String(yearEntry.year) === defYear ? '' : `ano=${yearEntry.year}`;
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push(err.message));
  try {
    await page.route('**/fornecedores.json', route => route.abort());
    await page.goto(`${base}/?casa=senado${yearParam ? `&${yearParam}` : ''}`);
    await page.waitForSelector('#rankings .bar-row');
    assert.equal(await page.locator('.house-switch [data-house=senado]').getAttribute('aria-pressed'), 'true', 'direct Senado ranking opens without deputy suppliers');
    if (coveredYear) assert.ok(await page.locator('#senator-ceiling .senator-ceiling-row').count() > 0, `direct Senado ceiling ranking required for covered year ${yearEntry.year}`);
    const manifestYears = new Set((manifest.years || []).map(y => y.year));
    const extraCovered = !coveredYear ? sIndex.years.find(y => isCoveredSenatorYear(y.year) && manifestYears.has(y.year)) : null;
    if (extraCovered) {
      const extraParam = String(extraCovered.year) === defYear ? '' : `&ano=${extraCovered.year}`;
      await page.goto(`${base}/?casa=senado${extraParam}`);
      await page.waitForSelector('#senator-ceiling .senator-ceiling-row');
      assert.ok(await page.locator('#senator-ceiling .senator-ceiling-row').count() > 0, `senators ceiling ranking required for covered year ${extraCovered.year}`);
    }
    await page.goto(`${base}/senador/${firstNamed.senatorId}-${slug}${yearParam ? `?${yearParam}` : ''}`);
    await page.waitForSelector('#detail[open] .senator-months');
    assert.ok(await page.locator('#detail .senator-month-row').count() > 0, 'direct senator route shows exercise months without deputy suppliers');
    await page.locator('#detail [data-p-follow]').click();
    assert.match(await text(page.locator('.profile-follow-notice')), /^Salvo neste navegador\./);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('clareia-favorites')).length), 1);

    const defaultYear = Number(defYear), latest = defaultYear - 1;
    const barePath = `/senador/${firstNamed.senatorId}-${slug}`;
    const years = [defaultYear, latest - 1, latest];
    await page.route(`${base}${barePath}`, async route => {
      const response = await route.fetch({ url: `${base}/` });
      await route.fulfill({ response });
    });
    await page.route('**/senadores/index.json', route => route.fulfill({ json: {
      schema: 'clareia.senators-index.v1', years: years.map(year => ({ year, file: `${year}.json` })),
    } }));
    for (const year of years) {
      await page.route(`**/senadores/${year}.json`, route => route.fulfill({ json: {
        schema: 'clareia.senators-year.v1', publicationId: 'profile-year-fixture', year, collectedAt: null,
        totalCents: firstNamed.totalCents, records: firstNamed.records,
        senators: year === defaultYear ? [] : [{ ...firstNamed, year }],
      } }));
    }
    await page.goto(`${base}${barePath}`);
    await page.waitForSelector('#detail[open] .profile-head');
    assert.equal(await page.title(), `${firstNamed.name.trim()} | Clareia`);
    assert.equal(new URL(page.url()).searchParams.get('ano'), String(latest));
    assert.equal(await text(page.locator('#detail .profile-head h3')), firstNamed.name.trim());
    assert.match(await text(page.locator('#detail .profile-head')), new RegExp(`CEAPS ${latest}`));
    assert.deepEqual(pageErrors, [], 'no uncaught JS errors on direct senator route');
  } finally {
    await page.close();
  }
});

check('unified search at 1440 and 390', async () => {
  const manifest = await (await fetch(base + '/manifest.json')).json();
  const publishedBase = '/' + manifest.base;
  const index = await (await fetch(base + publishedBase + '/index.json')).json();
  const deputy = index.scope.ids[0];
  const name = 'João Silveira <img onerror>';
  const ano = manifest.defaultYear - 1;
  const senator = { senatorId: 9201, year: ano, name: 'Cecília Senado', totalCents: 100, records: 1, photo: null, unassignedCents: 0, byType: {}, suppliers: {}, byMonth: {}, months: [], review: {}, ceiling: [] };
  const vote = { id: 'search-vote', date: `${manifest.defaultYear}-03-10`, description: 'Votação Crisantemo', objects: [], approved: '1', declared: { yes: 0, no: 0, other: 0 }, matchesDeclared: true };
  for (const width of [1440, 390]) {
    let indexRequests = 0, senateRequests = 0, billRequests = 0;
    const billsReady = Promise.withResolvers();
    const senateReady = Promise.withResolvers();
    const bills = Array.from({ length: 5 }, (_, i) => [77 + i, 'PL', 123 + i, manifest.defaultYear]);
    const longVotes = Array.from({ length: 5 }, (_, i) => ({ ...vote, id: `long-${i}`, description: 'Votação Mandacaru ' + 'x'.repeat(500) }));
    const page = await at(width, { before: async page => {
      await page.route(base + '/manifest.json', route => route.fulfill({ json: { ...manifest, senators: true } }));
      await page.route(base + publishedBase + '/index.json', route => route.fulfill({ json: {
        ...index, people: index.people.map(p => p.id === deputy ? { ...p, name, uf: 'SP' } : { ...p, uf: 'RJ' }),
      } }));
      await page.route(base + publishedBase + '/summary.json', async route => {
        const res = await route.fetch(), summary = await res.json();
        await route.fulfill({ json: { ...summary, billsId: 'search-fixture', people: summary.people.map(p => ({ ...p, party: p.id === deputy ? 'TST' : 'TXX' })) } });
      });
      await page.route('**/atividade/*.json', route => route.fulfill({ json: { bills: [], votes: [] } }));
      await page.route('**/votacoes/index.json', route => { indexRequests++; return route.fulfill({ json: { votes: [vote, ...longVotes] } }); });
      await page.route('**/votacoes/search-vote.json', route => route.fulfill({ json: { ...vote, differences: {}, rows: [] } }));
      await page.route('**/senadores/index.json', route => {
        senateRequests++;
        return route.fulfill({ json: { schema: 'clareia.senators-index.v1', years: [{ year: ano, file: `${ano}.json` }] } });
      });
      await page.route(`**/senadores/${ano}.json`, async route => {
        await senateReady.promise;
        return route.fulfill({ json: { schema: 'clareia.senators-year.v1', publicationId: 'search-fixture', year: ano, totalCents: 100, records: 1, collectedAt: null, senators: [senator] } });
      });
      await page.route('**/busca-projetos.json', async route => {
        billRequests++;
        await billsReady.promise;
        return route.fulfill({ json: bills });
      });
      await page.context().route('https://www.camara.leg.br/propostas-legislativas/77', route => route.fulfill({ body: 'Câmara' }));
    } });
    try {
      const input = page.getByRole('combobox', { name: 'Pergunte sobre os dados' });
      const list = page.locator('#suggestions');
      const group = label => list.getByRole('group', { name: label });
      const option = label => group(label).getByRole('option').first();
      await openMobileSections(page, 'votacoes');
      await page.locator('#votacao-chave').waitFor();
      assert.deepEqual([indexRequests, senateRequests, billRequests], [1, 0, 0]);
      assert.equal(await input.getAttribute('aria-controls'), 'suggestions');
      assert.equal(await list.getAttribute('role'), 'listbox');
      const billRequest = page.waitForRequest(r => r.url().endsWith('/busca-projetos.json'));
      await input.focus();
      await billRequest;
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('#search-examples button:focus').count(), 1);
      assert.equal(await list.getByRole('button', { includeHidden: true }).count(), 0);

      const painted = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      for (const dismiss of ['Tab', 'Enter', 'Escape']) {
        await input.fill(dismiss === 'Enter' ? 'Quem mais gastou?' : 'pl 12');
        await input.press(dismiss);
        if (dismiss === 'Escape') assert.equal(await input.evaluate(el => el === document.activeElement), true);
        assert.equal(await input.getAttribute('aria-expanded'), 'false');
        assert.equal(await input.getAttribute('aria-activedescendant'), null);
      }
      const billsLoaded = page.waitForResponse(r => r.url().endsWith('/busca-projetos.json'));
      billsReady.resolve();
      await (await billsLoaded).finished();
      await painted();
      assert.equal(await input.getAttribute('aria-expanded'), 'false');
      await page.locator('#answer-slot .answer').waitFor();
      await input.fill('cecilia');
      await input.fill('joao sil');
      const senateLoaded = page.waitForResponse(r => r.url().endsWith(`/senadores/${ano}.json`));
      senateReady.resolve();
      await (await senateLoaded).finished();
      await painted();
      await option('Deputados').waitFor();
      assert.equal(await option('Senadores').count(), 0);
      await input.fill('mandacaru');
      await option('Votações').waitFor();
      assert.equal(await option('Deputados').count(), 0);
      assert.equal(await page.locator('#search-examples').isVisible(), false);
      assert.equal(await page.locator('.editorial-search-examples').isVisible(), false);
      for (const model of ['editorial', 'explorador']) {
        await page.evaluate(model => { document.body.dataset.model = model; }, model);
        assert.deepEqual(await list.evaluate(el => ({
          list: el.scrollWidth <= el.clientWidth,
          page: document.documentElement.scrollWidth <= innerWidth,
          scrolls: el.scrollHeight > el.clientHeight,
        })), { list: true, page: true, scrolls: true }, `${model} at ${width}`);
      }
      await page.evaluate(() => { document.body.dataset.model = 'editorial'; });

      await input.fill('pl 12');
      const billOption = option('Projetos');
      assert.equal(await text(billOption), `PL 123/${manifest.defaultYear}`);
      assert.equal(await billOption.getAttribute('rel'), 'noopener');
      assert.equal(await billOption.getAttribute('target'), '_blank');
      await input.press('ArrowDown');
      assert.equal(await input.getAttribute('aria-activedescendant'), await billOption.getAttribute('id'));
      await input.press('ArrowUp');
      assert.equal(await input.getAttribute('aria-activedescendant'), await group('Projetos').getByRole('option').last().getAttribute('id'));
      await input.press('ArrowDown');
      assert.equal(await input.getAttribute('aria-activedescendant'), await billOption.getAttribute('id'));
      const opened = page.context().waitForEvent('page');
      await input.press('Enter');
      const popup = await opened;
      await popup.waitForURL('https://www.camara.leg.br/propostas-legislativas/77');
      await popup.close();

      await input.fill('joao silveira onerr');
      const deputyOption = option('Deputados');
      assert.equal(await text(deputyOption), name);
      assert.equal(await deputyOption.locator('img').count(), 0);
      await input.press('ArrowUp');
      const active = await input.getAttribute('aria-activedescendant');
      assert.equal(await list.locator('[aria-selected=true]').getAttribute('id'), active);
      await input.press('ArrowDown');
      assert.equal(await input.getAttribute('aria-activedescendant'), await list.getByRole('option').first().getAttribute('id'));
      await input.press('Enter');
      await page.waitForURL(url => url.pathname.startsWith(`/deputado/${deputy}-`));
      assert.equal(await text(page.locator('#detail .profile-head h3')), name);
      await page.locator('#detail [data-action=close]').first().click();
      await page.waitForURL(url => url.pathname === '/');

      await input.fill('cecilia');
      await option('Senadores').click();
      await page.waitForURL(url => url.pathname === '/senador/9201-cecilia-senado' && url.searchParams.get('ano') === String(ano));
      await page.locator('#detail .profile-head').waitFor();
      assert.match(await text(page.locator('#detail .profile-head')), new RegExp(`CEAPS ${ano}`));
      await page.locator('#detail [data-action=close]').first().click();
      await page.waitForURL(url => url.pathname === '/');

      for (const [query, label, filter] of [['tst', 'Partidos', 'TST'], ['sao paulo', 'Estados', 'São Paulo']]) {
        await input.fill(query);
        await option(label).click();
        const directory = page.locator('#pessoas');
        assert.equal(await directory.getByRole('button', { name: `Limpar filtro: ${filter}` }).count(), 1);
        assert.deepEqual(await directory.locator('.directory-card h3').allTextContents(), [name]);
        assert.equal(await directory.locator('#roster-query:focus').count(), 1);
      }
      await input.fill('crisantemo');
      await option('Votações').click();
      await page.waitForURL(url => url.pathname === '/votacao/search-vote');
      await recordsShown(page);
      assert.match(await text(page.locator('#detail')), /Votação Crisantemo/);
      assert.deepEqual([indexRequests, senateRequests, billRequests], [1, 1, 1]);
    } finally {
      billsReady.resolve();
      senateReady.resolve();
      await page.close();
    }
  }
});

check('party votes: /votacoes, /votacao/<id> and home block with routed fixtures at 1440 and 390', async () => {
  const data = await published();
  const known = data.people[0];
  needCase(Boolean(known), 'the published data has at least one deputy');
  const slugOf = name => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const expectedDeputyPath = `/deputado/${known.id}-${slugOf(known.name)}`;
  const voteOld = {
    id: 'v-old',
    date: '2025-03-10',
    description: 'Rejeitado requerimento de urgência',
    objects: [],
    declared: { yes: 120, no: 280, other: 5 },
    approved: '0',
    matchesDeclared: true,
  };
  const summary = 'Regula a transparência de <contratos> públicos.';
  const voteLatest = {
    id: 'v-latest',
    date: '2025-11-20',
    description: 'Aprovado o substitutivo',
    objects: [{ billId: 42, title: 'PL 42/2025 — Reforma <teste> "chave"', summary }],
    declared: { yes: 318, no: 135, other: 10 },
    approved: '1',
    matchesDeclared: false,
  };
  const indexFixture = { schema: 'clareia.party-votes-index.v1', votes: [voteOld, voteLatest] };
  const detailFixtures = {
    'v-latest': {
      ...voteLatest,
      differences: { yes: 2, no: -1, other: 0 },
      rows: [
        { party: null, label: 'Partido não confirmado', counts: { Sim: 2, 'Não': 0, 'Abstenção': 0, 'Obstrução': 0, semVoto: 0 }, deputies: [{ id: 999999999, category: 'Sim' }, { id: 999999998, category: 'Sim' }] },
        { party: 'PT', label: 'PT', counts: { Sim: 1, 'Não': 1, 'Abstenção': 0, 'Obstrução': 0, semVoto: 0 }, deputies: [{ id: known.id, category: 'Sim' }, { id: 999999991, category: 'Não' }] },
        { party: 'MDB', label: 'MDB', counts: { Sim: 1, 'Não': 0, 'Abstenção': 1, 'Obstrução': 0, semVoto: 0 }, deputies: [{ id: 999999992, category: 'Sim' }, { id: 999999993, category: 'Abstenção' }] },
        { party: 'PL', label: 'PL', counts: { Sim: 3, 'Não': 0, 'Abstenção': 0, 'Obstrução': 1, semVoto: 1 }, deputies: [{ id: 999999994, category: 'Sim' }, { id: 999999995, category: 'Sim' }, { id: 999999996, category: 'Sim' }, { id: 999999997, category: 'Obstrução' }, { id: 999999990, category: null }] },
      ],
    },
    'v-old': {
      ...voteOld,
      differences: { yes: 0, no: 0, other: 0 },
      rows: [{ party: 'PL', label: 'PL', counts: { Sim: 0, 'Não': 1, semVoto: 0 }, deputies: [{ id: known.id, category: 'Não' }] }],
    },
  };
  const routeShell = async page => {
    for (const pattern of [`${base}/votacoes`, `${base}/votacao/*`]) {
      await page.route(pattern, async route => {
        const res = await route.fetch({ url: `${base}/` });
        await route.fulfill({ response: res, status: 200 });
      });
    }
  };
  const routeVotes = async (page, { siteKey = 'test-key', voted = false, votes = indexFixture.votes } = {}) => {
    await routeShell(page);
    // app.js may be published without a Turnstile site key, which leaves the poll read-only: the checks vote with a test key and a stand-in widget.
    await page.route(/\/app\.js(\?|$)/, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(/TURNSTILE_SITE_KEY = '[^']*'/, `TURNSTILE_SITE_KEY = '${siteKey}'`) });
    });
    page.turnstileLoads = 0;
    await page.route('https://challenges.cloudflare.com/**', route => {
      page.turnstileLoads++;
      return route.fulfill({ contentType: 'text/javascript', body: `window.turnstile = { render(host, options) { host.textContent = options.sitekey; setTimeout(() => options.callback('turnstile-ok')); return host; }, remove(host) { host.textContent = ''; } };` });
    });
    await page.route('**/votacoes/*.json', async route => {
      const url = new URL(route.request().url()).pathname;
      if (url.endsWith('/votacoes/index.json')) return route.fallback();
      const id = decodeURIComponent(url.split('/').pop().replace(/\.json$/, ''));
      const fixture = detailFixtures[id];
      if (!fixture) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ json: fixture });
    });
    await page.route('**/votacoes/index.json', route => route.fulfill({ json: { ...indexFixture, votes } }));
    let browserToken = voted ? 'c'.repeat(64) : null, browserChoice = voted ? 'yes' : null, yes = 7, revision = 0;
    await page.route('**/api/enquetes/*', async route => {
      if (!route.request().url().endsWith('/v-latest')) return route.fulfill({ status: 204 });
      const headers = route.request().headers();
      if (route.request().method() === 'POST') {
        assert.match(headers['x-poll-token'] || '', /^[0-9a-f]{64}$/);
        assert.equal(headers['x-turnstile-token'], 'turnstile-ok');
        const choice = headers['x-poll-choice'];
        assert.ok(['yes', 'no'].includes(choice));
        browserToken = headers['x-poll-token'];
        if (browserChoice && browserChoice !== choice) yes += choice === 'yes' ? 1 : -1;
        if (browserChoice !== choice) revision++;
        browserChoice = choice;
      }
      return route.fulfill({ json: browserToken && browserToken === headers['x-poll-token']
        ? { choice: browserChoice, yes, no: 10 - yes, revision } : { choice: null, yes, no: 10 - yes } });
    });
  };

  for (const width of [1440, 390]) {
    const pec = { ...voteOld, id: 'v-pec', objects: [{ title: 'PEC 12/2025' }] };
    const requests = [];
    let releaseLatest;
    const delayedLatest = new Promise(resolve => { releaseLatest = resolve; });
    const carousel = await at(width, { search: '#votacao-chave', init: () => {
      localStorage.setItem('clareia.poll.v-old', 'c'.repeat(64));
    }, before: async page => {
      await page.clock.install();
      await routeVotes(page, { votes: [voteOld, voteLatest, pec] });
      await page.route('**/votacoes/v-pec.json', route => route.fulfill({ json: { ...detailFixtures['v-old'], ...pec } }));
      await page.route('**/api/enquetes/*', async route => {
        const id = new URL(route.request().url()).pathname.split('/').pop();
        if (route.request().method() === 'POST') {
          return route.fulfill({ json: { choice: 'yes', yes: 7, no: 3, revision: 1 } });
        }
        requests.push(id);
        if (id === 'v-latest') await delayedLatest;
        const returning = id === 'v-old' && route.request().headers()['x-poll-token'] === 'c'.repeat(64);
        // v-latest has no votes yet and v-pec answers without totals, as the Worker does when it cannot read them.
        return route.fulfill({ json: returning ? { choice: 'no', yes: 7, no: 3, revision: 1 } : id === 'v-latest' ? { choice: null, yes: 0, no: 0 } : { choice: null } });
      });
    } });
    try {
      const block = carousel.locator('#votacao-chave');
      const counter = block.locator('.key-vote-counter');
      const slides = block.locator('.key-vote-slide');
      const pollHeading = i => slides.nth(i).locator(`#visitor-poll-title-home-${i}`);
      const height = () => block.evaluate(el => el.getBoundingClientRect().height);
      const tick = () => carousel.clock.fastForward(5000);
      const assertSlide = async index => {
        assert.equal(await text(counter), `${index + 1}/3`);
        assert.equal(await block.locator('[aria-current="true"]').getAttribute('aria-label'), `Ir para a votação ${index + 1} de 3`);
        assert.equal(await slides.nth(index).getAttribute('aria-hidden'), null);
        assert.equal(await block.locator('.key-vote-slide[inert][aria-hidden="true"]:not([hidden])').count(), 2);
      };
      await pollHeading(0).waitFor();
      assert.equal(await text(slides.nth(0).locator('.visitor-poll-prompt')), 'Vote para ver o placar.', `no totals keeps the prompt at ${width}`);
      await carousel.mouse.move(0, 0);
      assert.equal(await block.getAttribute('aria-roledescription'), 'carrossel');
      assert.ok(await block.getAttribute('aria-label'));
      assert.equal(await block.getAttribute('aria-live'), 'off');
      assert.equal(await block.locator('a[href="/votacoes"]').count(), 1);
      assert.equal(await text(slides.nth(0).locator('.key-vote-title')), 'PEC 12/2025');
      assert.deepEqual(requests, ['v-pec']);
      await assertSlide(0);
      await carousel.evaluate(() => document.fonts.ready.then(() => {}));
      const initialHeight = await height();
      const changeHouse = house => carousel.evaluate(house => {
        Clareia.state.house = house;
        document.dispatchEvent(new CustomEvent('clareia:change'));
      }, house);
      await changeHouse('senado');
      assert.equal(await block.isHidden(), true);
      await tick();
      assert.deepEqual(requests, ['v-pec']);
      await changeHouse('camara');
      assert.equal(await block.isVisible(), true);
      await assertSlide(0);

      const latestRequest = carousel.waitForRequest('**/api/enquetes/v-latest');
      await carousel.clock.fastForward(2000);
      await assertSlide(0);
      assert.equal(await pollHeading(0).evaluate(el => {
        document.dispatchEvent(new CustomEvent('clareia:change'));
        return document.getElementById(el.id) === el;
      }), true, `refresh keeps the carousel poll mounted at ${width}`);
      await carousel.clock.fastForward(3000);
      await latestRequest;
      await assertSlide(1);
      assert.equal(await pollHeading(1).isHidden(), true);
      if (width > 720) assert.equal(await height(), initialHeight);
      releaseLatest();
      await pollHeading(1).waitFor();
      assert.equal(await text(slides.nth(1).locator('.visitor-poll-prompt')), 'Ninguém votou ainda. Seja o primeiro.');
      assert.equal(await slides.nth(1).locator('.visitor-poll-bar').count(), 0, `no bar without votes at ${width}`);
      assert.equal(await slides.nth(1).locator('.visitor-poll-button:visible').count(), 2);
      if (process.env.VOTE_SCREENSHOTS) await block.screenshot({ path: path.join(process.env.VOTE_SCREENSHOTS, `card-sem-votos-${width}.png`) });
      if (width > 720) assert.equal(await height(), initialHeight);
      await tick();
      await assertSlide(2);
      await pollHeading(2).waitFor();
      await slides.nth(2).locator('.visitor-poll-parties').waitFor();
      assert.equal(await slides.nth(2).locator('.visitor-poll-result').evaluate(el => el.scrollHeight <= el.clientHeight + 1), true, `no inner scroll in the carousel poll at ${width}`);
      if (width > 720) assert.equal(await height(), initialHeight);
      await tick();
      await assertSlide(0);
      await pollHeading(0).waitFor();
      if (width > 720) assert.equal(await height(), initialHeight);
      assert.deepEqual(requests, ['v-pec', 'v-latest', 'v-old']);

      await slides.nth(0).locator('.key-vote-title').hover();
      assert.equal(await block.getAttribute('aria-live'), 'polite');
      await tick();
      await assertSlide(0);
      await carousel.mouse.move(0, 0);
      await tick();
      await assertSlide(1);
      const pollButton = slides.nth(1).getByRole('button', { name: 'Sim', exact: true });
      await pollButton.focus();
      assert.equal(await block.getAttribute('aria-live'), 'polite');
      await tick();
      await assertSlide(1);
      await pollButton.blur();
      await tick();
      await assertSlide(2);

      await carousel.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert.equal(await block.getAttribute('aria-live'), 'polite');
      await tick();
      await assertSlide(2);
      await carousel.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await tick();
      await assertSlide(0);
      await carousel.emulateMedia({ reducedMotion: 'reduce' });
      await carousel.locator('#votacao-chave[aria-live="polite"]').waitFor();
      await tick();
      await assertSlide(0);

      const vote = slides.nth(0).getByRole('button', { name: 'Sim', exact: true });
      await vote.click();
      const tally = slides.nth(0).locator('.visitor-poll-tally');
      await tally.waitFor();
      const votedHeight = await height();
      const next = block.getByRole('button', { name: 'Próxima votação' });
      const previous = block.getByRole('button', { name: 'Votação anterior' });
      await next.press('Enter');
      await assertSlide(1);
      assert.equal(await height(), votedHeight);
      await previous.press('Space');
      await assertSlide(0);
      assert.equal(await text(tally), 'Seu voto foi Sim.');
      await previous.press('Space');
      await assertSlide(2);
      await block.getByRole('button', { name: 'Ir para a votação 2 de 3' }).press('Enter');
      await assertSlide(1);
      assert.deepEqual(requests, ['v-pec', 'v-latest', 'v-old']);
      assert.equal(await carousel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no carousel horizontal overflow at ${width}`);
      assert.deepEqual(carousel.errors, [], `carousel errors at ${width}`);
    } finally { releaseLatest(); await carousel.close(); }

    const home = await at(width, { search: '#votacao-chave', before: page => routeVotes(page, { votes: [voteLatest] }) });
    try {
      const block = home.locator('#votacao-chave');
      await block.waitFor({ state: 'visible' });
      assert.equal(await block.getAttribute('aria-roledescription'), null);
      assert.equal(await block.locator('.key-vote-controls').count(), 0);
      assert.ok(await block.evaluate(el => el.matches('#votacoes > .p-section-intro + .p-section-toggle + .p-section-body > .key-vote-home:first-child')), `card starts the body after the Votações heading and toggle at ${width}`);
      assert.ok(await home.locator('#projetos + #votacoes, #projetos + #em-pauta + #votacoes').count(), `Votações follows Projetos at ${width}`);
      assert.ok(await block.evaluate(el => el.getBoundingClientRect().top < innerHeight), `card anchor reaches the viewport at ${width}`);
      const blockText = clean(await block.innerText());
      assert.ok(blockText.includes('PL 42/2025 — Reforma <teste> "chave"'), `home block shows latest vote title at ${width}: ${blockText}`);
      assert.ok(blockText.includes('20/11/2025'), `home block shows latest date at ${width}`);
      assert.ok(blockText.includes('Aprovado 318 a 135'), `home block shows latest result at ${width}`);
      assert.equal(await text(block.locator('.vote-context')), summary);
      const homePoll = block.locator('.visitor-poll');
      await homePoll.waitFor({state: 'visible'});
      assert.equal(await text(homePoll.locator('h3')), 'Como os visitantes do Clareia votaram');
      assert.equal(await homePoll.locator('.visitor-poll-people').count(), 0, `no decorative avatars at ${width}`);
      assert.equal(await text(homePoll.locator('.visitor-poll-prompt')), '10 votos até agora · Sim 7 · Não 3');
      const beforeBar = await homePoll.locator('.visitor-poll-controls .visitor-poll-bar').evaluate(el => {
        const box = el.getBoundingClientRect(), prompt = el.previousElementSibling.getBoundingClientRect(), actions = el.nextElementSibling.getBoundingClientRect();
        return { share: el.style.getPropertyValue('--yes-share'), height: box.height, width: box.width, below: box.top >= prompt.bottom, above: box.bottom < actions.top };
      });
      assert.equal(beforeBar.share, '70%');
      assert.ok(beforeBar.height === 10 && beforeBar.width > 200 && beforeBar.below && beforeBar.above, `pre-vote bar sits between the counts and the buttons at ${width}: ${JSON.stringify(beforeBar)}`);
      assert.match(await text(homePoll.locator('.visitor-poll-note')), /não é pesquisa estatística/);
      assert.doesNotMatch(await text(homePoll), /bancada|partido/i, 'no party comparison before the vote');
      assert.equal(await homePoll.locator('.visitor-poll-result').isHidden(), true);
      if (process.env.VOTE_SCREENSHOTS) await block.screenshot({ path: path.join(process.env.VOTE_SCREENSHOTS, `card-${width}.png`) });
      const choices = [['yes', 'rgb(21, 81, 255)'], ['no', 'rgb(156, 47, 40)']];
      for (const [value, color] of choices) {
        const button = homePoll.locator(`button[value="${value}"]`);
        await button.hover();
        await home.waitForFunction(({value, color}) =>
          getComputedStyle(document.querySelector(`#votacao-chave .visitor-poll button[value="${value}"]`)).backgroundColor === color, {value, color});
      }
      const choice = width === 390 ? 'Não' : 'Sim';
      assert.equal(home.turnstileLoads, 0, 'Turnstile is not loaded before a vote');
      await homePoll.getByRole('button', {name: choice, exact: true}).click();
      const homeResult = homePoll.locator('.visitor-poll-result');
      await homeResult.waitFor({state: 'visible'});
      assert.equal(await text(homePoll.locator('h3')), 'Como os visitantes do Clareia votaram');
      assert.equal(await homePoll.locator('.visitor-poll-prompt').isHidden(), true);
      assert.equal(await text(homeResult.locator('[data-side="yes"] strong')), '70%');
      assert.equal(await text(homeResult.locator('[data-side="no"] strong')), '30%');
      assert.equal(await text(homeResult.locator('.visitor-poll-tally')), `Seu voto foi ${choice}.`);
      assert.equal(await block.evaluate(el => {
        document.dispatchEvent(new CustomEvent('clareia:change'));
        return document.querySelector('#votacoes > .p-section-body > .key-vote-home') === el;
      }), true, `filter refresh keeps the live poll mounted at ${width}`);
      assert.equal(await text(homeResult.locator('.visitor-poll-tally')), `Seu voto foi ${choice}.`);
      if (process.env.VOTE_SCREENSHOTS) await block.screenshot({ path: path.join(process.env.VOTE_SCREENSHOTS, `card-resultado-${width}.png`) });
      assert.equal(await block.locator('a[href="/votacao/v-latest"]').count(), 1, `home block links to /votacao/v-latest at ${width}`);
      assert.equal(await block.locator('a[href="/votacoes"]').count(), 1, `home block links to /votacoes at ${width}`);
      assert.equal(await home.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no home horizontal overflow at ${width}`);
      await block.locator('a[href="/votacao/v-latest"]').click();
      const openedResult = home.locator('#detail[open] .visitor-poll-result');
      await openedResult.waitFor({state: 'visible'});
      assert.match(await text(openedResult), new RegExp(`Seu voto foi ${choice}`));
      const otherChoice = choice === 'Sim' ? 'Não' : 'Sim';
      await openedResult.getByRole('button', {name: `Trocar meu voto para ${otherChoice}`}).click();
      await openedResult.getByRole('button', {name: `Trocar meu voto para ${choice}`}).waitFor();
      assert.equal(await text(openedResult.locator('.visitor-poll-tally')), `Seu voto foi ${otherChoice}.`);
      assert.equal(await text(homeResult.locator('.visitor-poll-tally')), `Seu voto foi ${otherChoice}.`);
      assert.equal(await text(homeResult.locator('[data-side="yes"] strong')), otherChoice === 'Sim' ? '80%' : '60%');
      assert.equal(home.turnstileLoads, 1, 'two votes load the Turnstile script once');
      await home.reload();
      await openedResult.waitFor();
      assert.match(await text(openedResult), new RegExp(`Seu voto foi ${otherChoice}`));
      await home.keyboard.press('Escape');
      await home.locator('#detail').waitFor({ state: 'hidden' });
      await openMobileSections(home, 'votacoes');
      await homeResult.getByRole('button', {name: `Trocar meu voto para ${choice}`}).waitFor();
      assert.deepEqual(home.errors, [], `home party-vote errors at ${width}`);
    } finally { await home.close(); }

    const listPage = await at(width, { search: 'votacoes', before: routeVotes });
    try {
      await listPage.waitForSelector('#detail[open] .party-votes-list');
      const items = await listPage.locator('#detail .party-vote-link').evaluateAll(els => els.map(a => ({ href: a.getAttribute('href'), text: a.innerText.replace(/\s+/g, ' ').trim() })));
      assert.equal(items.length, 2, `two key votes listed at ${width}`);
      assert.ok(items.some(i => i.href === '/votacao/v-latest' && i.text.includes('PL 42/2025 — Reforma <teste> "chave"') && i.text.includes('20/11/2025') && i.text.includes('Aprovado 318 a 135')), `latest vote item at ${width}`);
      assert.ok(items.some(i => i.href === '/votacao/v-old' && i.text.includes('Rejeitado requerimento de urgência') && i.text.includes('10/03/2025') && i.text.includes('Rejeitado 120 a 280')), `old vote item at ${width}`);
      assert.equal(await text(listPage.locator('#detail .vote-context')), summary);
      const overflow = await listPage.evaluate(() => { const d = document.querySelector('#detail'); return { page: document.documentElement.scrollWidth > window.innerWidth, dialog: d.scrollWidth > d.clientWidth }; });
      assert.equal(overflow.page, false, `no page overflow on /votacoes at ${width}`);
      assert.equal(overflow.dialog, false, `no dialog overflow on /votacoes at ${width}`);
      assert.deepEqual(listPage.errors, [], `/votacoes errors at ${width}`);
    } finally { await listPage.close(); }

    const votePage = await at(width, { search: 'votacao/v-latest', reducedMotion: 'reduce', before: routeVotes });
    try {
      await votePage.waitForSelector('#detail[open] .party-vote-rows');
      assert.ok((await text(votePage.locator('#detail .vote-context'))).endsWith(summary));
      assert.equal(await text(votePage.locator('#detail .vote-detail-desc')), 'Aprovado o substitutivo');
      const poll = votePage.locator('#detail .visitor-poll');
      await poll.waitFor({state: 'visible'});
      assert.match(await text(poll.locator('.visitor-poll-note')), /não é pesquisa estatística nem dado oficial da Câmara/);
      assert.equal(await poll.locator('.visitor-poll-result').isHidden(), true);
      assert.equal(await text(poll.locator('.visitor-poll-prompt')), '10 votos até agora · Sim 7 · Não 3');
      if (process.env.VOTE_SCREENSHOTS) await votePage.locator('#detail').screenshot({ path: path.join(process.env.VOTE_SCREENSHOTS, `enquete-${width}.png`) });
      await poll.getByRole('button', {name: 'Sim', exact: true}).click();
      const result = poll.locator('.visitor-poll-result');
      await result.waitFor({state: 'visible'});
      assert.equal(await text(result.locator('[data-side="yes"] small')), '7 votos');
      assert.equal(await text(result.locator('[data-side="no"] small')), '3 votos');
      assert.match(await text(result), /Seu voto foi Sim/);
      await result.locator('.visitor-poll-chips li').first().waitFor();
      assert.deepEqual((await result.locator('.visitor-poll-chips li').allInnerTexts()).map(clean), ['MDB', 'PL']);
      assert.match(await text(result.locator('.visitor-poll-parties')), /2 de 3 bancadas/);
      assert.match(await text(result.locator('.visitor-poll-sample')), /poucos votos/i, `small sample is flagged at ${width}`);
      assert.equal(await result.locator('.visitor-poll-percentages.is-small').count(), 1, `small sample de-emphasizes the percentages at ${width}`);
      assert.equal(await result.evaluate(el => el.scrollHeight <= el.clientHeight + 1), true, `no inner scroll in the poll result at ${width}`);
      assert.doesNotMatch(await text(result), /\bPT\b|Partido não confirmado/);
      assert.equal(await poll.getByRole('button', {name:'Sim', exact:true}).count(), 0, 'initial choices are hidden after voting');
      assert.equal(await text(result.getByRole('button')), 'Trocar meu voto para Não');
      const homeResult = votePage.locator('#votacao-chave [aria-labelledby="visitor-poll-title-home-0"] .visitor-poll-result');
      assert.equal(await text(homeResult.locator('[data-side="yes"] strong')), '70%', 'the home poll updates after a vote from the dialog');
      await votePage.reload();
      await result.waitFor({state: 'visible'});
      assert.match(await text(result), /Seu voto foi Sim/);
      if (process.env.VOTE_SCREENSHOTS) await votePage.locator('#detail').screenshot({ path: path.join(process.env.VOTE_SCREENSHOTS, `painel-${width}.png`) });
      const labels = await votePage.locator('#detail .party-vote-label').allInnerTexts();
      assert.deepEqual(labels.map(clean), ['PL (5)', 'MDB (2)', 'PT (2)', 'Partido não confirmado (2)'], `party bar order with Partido não confirmado last at ${width}`);

      const bars = await votePage.locator('#detail .vote-bar').evaluateAll(els => els.map(el => ({
        role: el.getAttribute('role'),
        aria: el.getAttribute('aria-label'),
        height: el.getBoundingClientRect().height,
      })));
      assert.equal(bars.length, 4, `four party bars at ${width}`);
      assert.ok(bars.every(b => b.role === 'img' && b.aria && b.height >= 12), `accessible bars with minimum height at ${width}: ${JSON.stringify(bars)}`);
      assert.ok(bars[0].aria.includes('PL: 3 de 5 Sim') && bars[0].aria.includes('1 Obstrução') && bars[0].aria.includes('1 Sem voto'), `PL bar aria-label: ${bars[0].aria}`);
      assert.ok(await votePage.locator('#detail .vote-legend li').count() >= 5, `visible legend at ${width}`);
      const legend = (await votePage.locator('#detail .vote-legend li').allInnerTexts()).map(clean).filter(label => label !== 'Metade da bancada');
      assert.ok(legend.every(label => bars.some(b => b.aria.includes(` ${label}`))), `legend lists only categories that occur at ${width}: ${legend}`);
      assert.equal(await text(votePage.locator('#detail .vote-result-verdict')), 'Aprovado', `official result leads at ${width}`);
      assert.deepEqual((await votePage.locator('#detail .vote-result-tally dd').allInnerTexts()).map(clean), ['318', '135', '10'], `official tally at ${width}`);
      assert.ok((await votePage.locator('#detail .vote-result-bar').getAttribute('aria-label')).includes('318 Sim'), `official bar text at ${width}`);
      assert.equal(await votePage.locator('#detail .party-vote-rows .pv-sim').count(), 4, `Sim column in every party row at ${width}`);

      const mismatch = clean(await votePage.locator('#detail .vote-mismatch-note').innerText());
      assert.ok(mismatch.includes('+2') && mismatch.includes('-1') && mismatch.includes('0'), `matchesDeclared=false note shows signed differences at ${width}: ${mismatch}`);

      const ptBtn = votePage.locator('#detail .party-vote-row[data-party-row="PT"] .party-vote-toggle');
      assert.equal(await ptBtn.getAttribute('aria-expanded'), 'false', `PT collapsed initially at ${width}`);
      await ptBtn.click();
      assert.equal(await ptBtn.getAttribute('aria-expanded'), 'true', `PT expanded on click at ${width}`);
      const ptLinks = await votePage.locator('#detail .party-vote-row[data-party-row="PT"] .party-deputies a').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.textContent.trim()]));
      assert.ok(ptLinks.some(([href, name]) => href === expectedDeputyPath && name === known.name), `known deputy links to deputyPath at ${width}: ${JSON.stringify(ptLinks)}`);
      assert.ok(ptLinks.some(([href, name]) => href === '/deputado/999999991' && name.includes('999999991')), `unknown deputy shows id and links to /deputado/<id> at ${width}: ${JSON.stringify(ptLinks)}`);

      const plBtn = votePage.locator('#detail .party-vote-row[data-party-row="PL"] .party-vote-toggle');
      await plBtn.click();
      assert.ok(clean(await votePage.locator('#detail .party-vote-row[data-party-row="PL"] .party-deputies').innerText()).includes('Sem voto'), `null category renders as Sem voto at ${width}`);

      const src = votePage.locator('#detail .vote-source a');
      assert.equal(clean(await src.innerText()), 'Câmara dos Deputados, dados abertos', `source text at ${width}`);
      assert.equal(await src.getAttribute('href'), 'https://dadosabertos.camara.leg.br/api/v2/votacoes/v-latest', `source URL at ${width}`);
      assert.equal(await src.getAttribute('target'), '_blank', `source target at ${width}`);
      assert.equal(await src.getAttribute('rel'), 'noopener noreferrer', `source rel at ${width}`);

      const overflow = await votePage.evaluate(() => { const d = document.querySelector('#detail'); return { page: document.documentElement.scrollWidth > window.innerWidth, dialog: d.scrollWidth > d.clientWidth }; });
      assert.equal(overflow.page, false, `no page overflow on /votacao/v-latest at ${width}`);
      assert.equal(overflow.dialog, false, `no dialog overflow on /votacao/v-latest at ${width}`);
      assert.deepEqual(votePage.errors, [], `/votacao/v-latest errors at ${width}`);
    } finally { await votePage.close(); }
  }

  // Without a site key, or when the browser refuses to store the token, a vote already cast is shown and no vote is offered.
  const voter = () => localStorage.setItem('clareia.poll.v-latest', 'c'.repeat(64));
  const blocked = () => { localStorage.setItem('clareia.poll.v-latest', 'c'.repeat(64)); Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError'); }; };
  for (const [label, init, siteKey] of [['no site key', voter, ''], ['blocked localStorage', blocked, 'test-key']]) {
    const readOnly = await at(1440, { search: 'votacao/v-latest', init, before: page => routeVotes(page, { siteKey, voted: true }) });
    try {
      const poll = readOnly.locator('#detail .visitor-poll');
      await poll.locator('.visitor-poll-result').waitFor({ state: 'visible' });
      assert.match(await text(poll), /Seu voto foi Sim/, label);
      assert.equal(await readOnly.locator('.visitor-poll button:visible').count(), 0, `${label}: no vote buttons`);
      assert.deepEqual(readOnly.errors, [], label);
    } finally { await readOnly.close(); }
  }

  const missingVote = await at(1440, { search: 'votacao/nao-existe', before: routeVotes });
  try {
    await missingVote.waitForSelector('#detail[open] [role="alert"]');
    const txt = clean(await missingVote.locator('#detail').innerText());
    assert.ok(txt.includes('Votação não encontrada'), `missing vote shows not found: ${txt}`);
    assert.ok(txt.includes('Nenhuma outra votação'), `missing vote states no other vote shown: ${txt}`);
    assert.deepEqual(missingVote.errors.filter(e => !/404/.test(e)), [], 'no JS errors on missing vote');
  } finally { await missingVote.close(); }

  let index404Seen = false;
  const home404 = await at(1440, { before: async page => { await page.route('**/votacoes/index.json', route => { index404Seen = true; return route.fulfill({ status: 404, body: '' }); }); } });
  try {
    await home404.waitForTimeout(300);
    assert.equal(index404Seen, true, 'home requested votacoes/index.json');
    assert.equal(await home404.locator('#votacao-chave').isHidden(), true, 'home block stays hidden when index returns 404');
    assert.equal(await home404.locator('.full-portal').isVisible(), true, 'home page remains intact when index returns 404');
    assert.deepEqual(home404.errors.filter(e => !/404/.test(e)), [], 'no JS errors on home when index returns 404');
  } finally { await home404.close(); }
});

check('patrimony: held and no-assets declarations show no amount in the profile', async () => {
  const manifest = await (await fetch(`${base}/manifest.json`)).json();
  needCase(Boolean(manifest.domains?.patrimonio), 'the built site has no patrimonio.json published');
  const index = await (await fetch(`${base}/${manifest.base}/index.json`)).json(), data = await (await fetch(`${base}/${manifest.base}/patrimonio.json`)).json();
  const texts = { retido: 'Declaração em revisão.', 'sem-bens-publicados': 'Candidatura localizada, sem bens publicados nessa captura.' };
  const people = new Set(Object.keys(texts).map(status => index.people.find(p => data.deputies[p.id]?.some(row => row.status === status))).filter(Boolean));
  needCase(people.size > 0, 'the published patrimony has no held or no-assets declaration');
  for (const p of people) {
    const slug = p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), page = await at(1440, { search: `deputado/${p.id}-${slug}` });
    await page.waitForSelector('#profile-patrimony .patrimony-list');
    // textContent, not innerText: the elections without a link sit in a closed <details>.
    const shown = await page.locator('#profile-patrimony .patrimony-list > div').evaluateAll(rows => rows.map(row => ({ year: Number(row.querySelector('dt').textContent.replace(/\D/g, '')), value: row.querySelector('.patrimony-value').textContent.trim(), text: row.textContent })));
    assert.deepEqual(shown.map(row => row.year).sort(), data.elections.map(e => e.year).sort(), `one row per election for deputy ${p.id}`);
    const declared = new Map(data.deputies[p.id].map(row => [row.year, row.status]));
    for (const { year, value, text } of shown) {
      if (declared.get(year) === 'declarado') { assert.match(value, /R\$/, `${year} shows the declared total`); continue; }
      assert.equal(value, texts[declared.get(year)] ?? 'Sem candidatura vinculada com segurança.', `${year} for deputy ${p.id}`);
      assert.doesNotMatch(text, /R\$/, `${year} for deputy ${p.id} shows no amount`);
    }
    await page.close();
  }
});

// Plenary attendance is a file of its own per year; a build without it publishes neither the block nor the ranking.
async function publishedAttendance() {
  const manifest = await (await fetch(`${base}/manifest.json`)).json(), index = await (await fetch(`${base}/${manifest.base}/index.json`)).json();
  needCase(Boolean(index.attendance), 'the built site has no presenca.json published for the default year');
  const data = await (await fetch(`${base}/${manifest.base}/presenca.json`)).json();
  // Only who has a profile page: a deputy without expense data in the year has none.
  const people = index.scope.ids.filter(id => !index.withoutData?.includes(id)).map(id => ({ ...index.people.find(p => p.id === id), own: data.people[id] })).filter(p => p.own);
  const path = p => `deputado/${p.id}-${p.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
  return { index, data, people, path, year: index.scope.year };
}
check('attendance: the profile shows the Câmara table as published, and no data or a held page never reads as zero, at 390 and 1440', async () => {
  const { data, people, path, year } = await publishedAttendance();
  const shown = people.find(p => p.own.totals), noData = people.find(p => p.own.noData), held = people.find(p => p.own.held);
  needCase(Boolean(shown), 'the published attendance has a deputy with the totals table');
  assert.equal(data.labels.length, 6);
  for (const width of [390, 1440]) {
    let page = await at(width, { search: path(shown) });
    await page.waitForSelector('#profile-attendance .attendance-table');
    const block = page.locator('#profile-attendance');
    assert.equal(await text(block.locator('h3')), `Presença no plenário · ${year}`);
    const rows = await block.locator('tbody tr').evaluateAll(list => list.map(row => [...row.cells].map(cell => cell.textContent.trim())));
    assert.deepEqual(rows, shown.own.totals.map(([count, percent], i) => [data.labels[i], count.toLocaleString('pt-BR'), percent]), `the six totals as the Câmara gives them at ${width}`);
    assert.match(await text(block), /Números da Câmara \(Ato da Mesa 191\/2017\), só sessões deliberativas do plenário, no período de exercício do mandato\./);
    assert.equal(await block.locator('a').getAttribute('href'), `https://www.camara.leg.br/deputados/${shown.id}/presenca-plenario/${year}`);
    const fit = await block.evaluate(el => { const box = el.closest('.dialog-body') ?? el.closest('dialog'), table = el.querySelector('table').getBoundingClientRect(), outer = box.getBoundingClientRect(); return { left: table.left >= outer.left - 0.5, right: table.right <= outer.right + 0.5, scroll: box.scrollWidth <= box.clientWidth + 1 }; });
    assert.deepEqual(fit, { left: true, right: true, scroll: true }, `the table fits the profile at ${width}`);
    const stat = page.locator('#detail .profile-stats > :nth-child(2) + #profile-attendance-stat'), days = n => n.toLocaleString('pt-BR') + (n === 1 ? ' dia' : ' dias'), [sessions, , justified, unjustified] = shown.own.totals.slice(2).map(([count]) => count);
    assert.equal(await text(stat.locator('span')), 'Faltas não justificadas no plenário');
    assert.equal(await stat.locator('strong').evaluate(el => el.firstChild.textContent), days(unjustified), 'the summary row repeats the table figure at ' + width);
    assert.equal(rows[5][1], unjustified.toLocaleString('pt-BR'));
    assert.equal(await text(stat.locator('small')), justified.toLocaleString('pt-BR') + (justified === 1 ? ' justificada' : ' justificadas') + ' · de ' + days(sessions) + ' com sessão');
    assert.ok(await stat.evaluate(el => { const own = el.getBoundingClientRect(), box = el.closest('.profile-stats').getBoundingClientRect(), label = el.querySelector('span').getBoundingClientRect(), value = el.querySelector('strong').getBoundingClientRect(); return own.right <= box.right + 0.5 && value.right <= own.right && label.right <= value.left + 0.5; }), 'the summary row keeps label and value apart at ' + width);
    await stat.click();
    await page.waitForFunction(() => { const head = document.querySelector('#detail .dialog-header').getBoundingClientRect(), top = document.querySelector('#profile-attendance h3').getBoundingClientRect().top; return top >= head.bottom - 1 && top < innerHeight; });
    assert.deepEqual(page.errors, []);
    await page.close();
    for (const [p, message] of [[noData, `A Câmara não tem dado de presença para ${year}.`], [held, 'Em revisão.']]) {
      if (!p) continue;
      page = await at(width, { search: path(p) });
      await page.waitForFunction(() => { const el = document.querySelector('#profile-attendance .records-note'); return el && !/Carregando/.test(el.textContent); });
      const said = clean(await page.locator('#profile-attendance').evaluate(el => el.textContent.replace(el.querySelector('h3').textContent, '')));
      assert.ok(said.startsWith(message), `deputy ${p.id} reads "${message}" at ${width}`);
      assert.equal(await page.locator('#profile-attendance table').count(), 0);
      assert.doesNotMatch(said.replace(message, ''), /\d/, `no number for deputy ${p.id}`);
      assert.equal(await text(page.locator('#profile-attendance-stat strong')), p === noData ? 'sem dado da Câmara' : 'em revisão', 'summary row of deputy ' + p.id + ' at ' + width);
      await page.close();
    }
  }
  if (!noData) throw new NoCase('the published attendance has no deputy the Câmara lacks data for (table checked)');
});
check('attendance: a deputy of the year without a page has no attendance block', async () => {
  const { index, data, path } = await publishedAttendance();
  const p = index.people.find(person => index.scope.ids.includes(person.id) && !data.people[person.id] && !index.withoutData?.includes(person.id));
  needCase(Boolean(p), 'every deputy with a profile has an attendance page');
  const page = await at(1440, { search: path(p) });
  await page.waitForFunction(() => document.querySelector('#detail').open && !document.querySelector('#profile-attendance'));
  assert.equal(await page.locator('#profile-attendance-stat').count(), 0);
  await page.close();
});
check('attendance: the ranking orders by days of unjustified absence, counts who stays out and keeps values clear of the bars at 390 and 1440', async () => {
  const { index, data, people } = await publishedAttendance();
  const every = index.scope.ids.map(id => data.people[id]).filter(Boolean), outside = { noData: every.filter(own => own.noData).length, held: every.filter(own => own.held).length };
  needCase(people.some(p => p.own.totals), 'the published attendance has a deputy with the totals table');
  for (const width of [390, 1440]) {
    const page = await at(width);
    const dockLink = page.locator('.section-dock a[href="#votacoes"] + a');
    assert.equal(await dockLink.getAttribute('href'), '/presenca', 'dock link after Votações at ' + width);
    await dockLink.click();
    await page.waitForURL(`${base}/presenca`);
    await page.waitForSelector('#presenca .attendance-row');
    const section = page.locator('#presenca');
    assert.equal(await text(section.locator('h2')), 'Presença no plenário');
    assert.ok((await text(section.locator('.p-description'))).includes(' em ' + index.scope.year + '.'), 'the section says its year at ' + width);
    assert.equal(await section.evaluate(el => el.previousElementSibling?.id), 'votacoes', 'Presença follows Votações at ' + width);
    assert.equal(await page.locator('#rankings .attendance-row').count(), 0, 'the spending rankings carry no attendance at ' + width);
    const expected = await page.evaluate(entries => window.ClareiaData.dataset().filter(p => entries[p.officialId]?.totals).map(p => ({ id: p.id, name: p.name, days: entries[p.officialId].totals[5][0], percent: entries[p.officialId].totals[5][1], justified: entries[p.officialId].totals[4][0] })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name, 'pt-BR')), data.people);
    const read = () => section.locator('.attendance-row').evaluateAll(rows => rows.map(row => ({ id: row.dataset.id, name: row.querySelector('.attendance-who b').textContent, value: row.querySelector('.attendance-value').firstChild.textContent, detail: row.querySelector('.attendance-value small').textContent })));
    const first = await read();
    assert.equal(first.length, Math.min(10, expected.length));
    assert.deepEqual(first.map(r => [r.id, r.name, r.value]), expected.slice(0, 10).map(e => [e.id, e.name, `${e.days} ${e.days === 1 ? 'falta' : 'faltas'}`]), `order and values at ${width}`);
    for (const [i, row] of first.entries()) { assert.ok(row.detail.startsWith('sem justificativa (' + expected[i].percent + ' de '), 'the Câmara percent is shown as given'); assert.match(row.detail, new RegExp(`· ${expected[i].justified} faltas? justificadas?$`)); }
    const left = [outside.noData ? `${outside.noData} sem dado da Câmara` : '', outside.held ? `${outside.held} em revisão` : ''].filter(Boolean).join(', ');
    if (left) assert.equal(await text(section.locator('.attendance-left')), `Fora do ranking: ${left}.`);
    else assert.equal(await section.locator('.attendance-left').count(), 0);
    const layout = await section.locator('.attendance-row').evaluateAll(rows => rows.map(row => {
      const box = name => row.querySelector(name).getBoundingClientRect(), who = box('.attendance-who'), track = box('.track'), value = box('.attendance-value'), small = box('.attendance-value small'), own = row.getBoundingClientRect();
      const apart = (a, b) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
      return { clear: apart(who, track) && apart(track, value) && apart(who, value), inside: value.right <= own.right + 0.5 && small.right <= own.right + 0.5 && own.right <= innerWidth + 0.5 && own.left >= 0, stacked: value.top >= who.bottom - 0.5 && track.top >= value.bottom - 0.5, beside: value.left >= track.right - 0.5 && track.left >= who.right - 0.5, bar: track.width };
    }));
    for (const [i, row] of layout.entries()) {
      assert.ok(row.clear, `name, bar and value do not overlap in row ${i + 1} at ${width}`);
      assert.ok(row.inside, `row ${i + 1} stays inside the page at ${width}`);
      assert.ok(width === 390 ? row.stacked : row.beside, `row ${i + 1} is ${width === 390 ? 'stacked' : 'in one line'} at ${width}`);
      assert.ok(row.bar >= 80, `the bar keeps its room in row ${i + 1} at ${width}`);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`);
    if (expected.length > 10) {
      await section.locator('[data-action=attendance-more]').click();
      assert.deepEqual((await read()).map(r => r.id), expected.slice(0, 20).map(e => e.id));
      await page.locator('#attendance-ranking [data-action=attendance-less]').click();
      assert.equal((await read()).length, 10);
    }
    await page.locator('#attendance-ranking .attendance-row').first().click();
    await page.waitForSelector('#detail[open] #profile-attendance .attendance-table');
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});
check('attendance: a year without presenca.json has no Presença section and no dock link', async () => {
  const page = await at(1440, { before: p => p.route('**/index.json', async route => { if (/\/(?:votacoes|senadores|share)\/index\.json(?:$|\?)/.test(route.request().url())) return route.fallback(); const res = await route.fetch(), j = await res.json(); Reflect.deleteProperty(j, 'attendance'); await route.fulfill({ response: res, json: j }); }) });
  await page.waitForSelector('#votacoes');
  assert.equal(await page.locator('#presenca, #attendance-ranking, .section-dock a[href="#presenca"]').count(), 0);
  assert.equal(await page.locator('#votacoes').evaluate(el => el.nextElementSibling?.id), 'dimensoes');
  assert.deepEqual(page.errors, []);
  await page.close();
});

check('home following band shows suggestions, news and no changes at 390 and 1440', async () => {
  const noNews = 'Sem novidades desde sua última visita';
  const empty = 'Acompanhe um representante e veja aqui o que mudou.';
  for (const width of [390, 1440]) {
    const page = await at(width, { reducedMotion: 'reduce' });
    try {
      const band = page.locator('#home-following'), cards = band.locator('.home-following-people a');
      const suggestions = band.locator('[data-p-follow]');
      const checkTargets = async () => {
        assert.ok(await band.evaluate(el => [...el.querySelectorAll('button, a')].every(target => {
          const { width, height } = target.getBoundingClientRect();
          return width >= 44 && height >= 44;
        })), `band touch targets at ${width}`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page fits at ${width}`);
        assert.doesNotMatch(await text(band), /—| -- /);
      };
      assert.equal(await text(band.locator('h2')), 'Quem você acompanha');
      assert.equal(await text(band.locator('p')), empty);
      const suggestionIds = await suggestions.evaluateAll(els => els.map(el => el.dataset.pFollow));
      assert.equal(suggestionIds.length, 3);
      assert.deepEqual(suggestionIds, await page.locator('#saved-list [data-p-follow]').evaluateAll(els => els.map(el => el.dataset.pFollow)));
      await checkTargets();

      const [id] = suggestionIds;
      await suggestions.first().click();
      assert.equal(await text(cards.locator('small')), noNews);
      assert.ok(await band.locator('.home-following-card').first().evaluate(card => {
        card.scrollIntoView({ block: 'center' });
        const heart = card.querySelector('.follow-button'), b = heart.getBoundingClientRect(), c = card.getBoundingClientRect();
        return b.top >= c.top - 1 && b.bottom <= c.bottom + 1 && b.right <= c.right + 1 && heart.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      }), `unfollow heart sits inside its card and takes the tap at ${width}`);
      assert.equal(await cards.locator('.follow-new').count(), 0);
      await cards.first().click();
      const follow = page.locator('#detail[open] [data-p-follow]');
      await follow.click();
      assert.equal(await text(band.locator('p')), empty, 'unfollowing updates the band behind the profile');
      await follow.click();
      assert.equal(await text(page.locator('.profile-follow-notice')), 'Salvo neste navegador. Na próxima visita, as novidades aparecem no topo da página inicial.');
      await page.keyboard.press('Escape');
      await band.waitFor({ state: 'visible' });
      await page.waitForFunction(id => JSON.parse(localStorage.getItem('clareia-last-visit'))?.people?.[id]?.months.length, id);

      const expected = await page.evaluate(id => {
        const C = window.Clareia, people = [C.person(id), ...C.all().filter(p => p.id !== id).slice(0, 4)];
        const visit = JSON.parse(localStorage.getItem('clareia-last-visit'));
        visit.people[id].months = [];
        localStorage.setItem('clareia-last-visit', JSON.stringify(visit));
        localStorage.setItem('clareia-favorites', JSON.stringify(people.map(p => p.id)));
        return people.slice(0, 4).map(p => C.deputyPath(p) + C.yearQuery());
      }, id);
      await page.reload();
      await band.locator('.follow-new').waitFor();
      assert.equal(await text(cards.first().locator('.follow-new')), 'novo');
      assert.equal(await text(cards.first().locator('small')), 'novo mês publicado');
      assert.equal(await text(cards.nth(1).locator('small')), noNews);
      assert.deepEqual(await cards.evaluateAll(els => els.map(el => el.getAttribute('href'))), expected, 'four profiles in saved order');
      assert.equal(await cards.locator('.avatar').count(), 4);
      const all = band.getByRole('link', { name: 'Ver todos (5)' });
      assert.equal(await all.getAttribute('href'), '#acompanhar');
      await checkTargets();

      await page.waitForFunction(id => JSON.parse(localStorage.getItem('clareia-last-visit'))?.people?.[id]?.months.length, id);
      await page.reload();
      await cards.first().waitFor();
      await page.waitForLoadState('networkidle');
      assert.equal(await band.locator('.follow-new').count(), 0);
      assert.deepEqual(await cards.locator('small').allInnerTexts(), Array(4).fill(noNews));
      await checkTargets();
      await page.locator('.footer [data-p=reset-saved]').click();
      assert.equal(await text(band.locator('p')), empty, 'clearing favorites updates the band in place');
      assert.deepEqual(page.errors, []);
    } finally { await page.close(); }
  }
});

check('acompanhar: empty state suggests by name for the selected UF (not top spender), and return visit shows novo badge and brief stats', async () => {
  const page = await at(1440);
  try {
    const info = await page.evaluate(async () => {
      const C = window.Clareia, D = window.ClareiaData;
      const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
      const latest = D.years.length ? Math.max(...D.years.map(y => Number(y.year))) : Number(D.year);
      const summary = await (await fetch(`${D.yearBase(latest)}/summary.json`)).json();
      const entryOf = new Map(summary.people.map(p => [String(p.id), p]));
      const top = C.byTotal().find(p => { const e = entryOf.get(String(p.officialId)); return e && !e.noExercise && e.categories?.length; });
      const entry = entryOf.get(String(top.officialId));
      const active = C.all().filter(p => !p.noExercise);
      const otherUf = [...new Set(active.map(p => p.uf).filter(uf => uf && uf !== top.uf))].sort()[0] || null;
      const brExpected = [...active].sort(byName).slice(0, 3).map(p => p.id);
      const ufExpected = otherUf ? active.filter(p => p.uf === otherUf).sort(byName).slice(0, 3).map(p => p.id) : [];
      const noExerciseId = C.all().find(p => p.noExercise && entryOf.get(String(p.officialId))?.noExercise)?.id ?? null;
      const topCat = [...entry.categories].sort((a, b) => b.cents - a.cents || C.label(a.category).localeCompare(C.label(b.category), 'pt-BR'))[0];
      return {
        latest, topId: top.id, topName: top.name, topMoney: C.money(entry.cents), topCatLabel: C.label(topCat.category),
        topComparable: entry.comparable === true && summary.people.some(p => p.comparable === true), otherUf, brExpected, ufExpected, noExerciseId,
        otherId: C.byTotal().find(p => p.id !== top.id).id,
      };
    });
    needCase(Boolean(info.otherUf && info.ufExpected.length), 'the published data has a UF distinct from the top spender');
    const emptyCopy = await text(page.locator('#saved-list .saved-empty'));
    assert.ok(emptyCopy.includes('do Brasil'), `initial empty state mentions Brasil: ${emptyCopy}`);
    assert.doesNotMatch(emptyCopy, /ranking|mais gastou|mais buscados/i, 'empty state copy avoids ranking terms');
    assert.ok((await text(page.locator('#acompanhar .saved-panel'))).includes('Sem cadastro. Nenhum e-mail ou alerta externo é enviado.'));
    const brIds = await page.locator('#saved-list .saved-empty [data-p-follow]').evaluateAll(els => els.map(el => el.dataset.pFollow));
    assert.deepEqual(brIds, info.brExpected, 'initial suggestions are first 3 by name');

    await page.locator(`[data-p-uf="${info.otherUf}"]`).click();
    await page.locator('[data-p=apply-state]').click();
    const ufCopy = await text(page.locator('#saved-list .saved-empty'));
    assert.ok(ufCopy.includes(info.otherUf), `filtered empty state mentions ${info.otherUf}: ${ufCopy}`);
    assert.doesNotMatch(ufCopy, /ranking|mais gastou|mais buscados/i, 'filtered empty state copy avoids ranking terms');
    const ufIds = await page.locator('#saved-list .saved-empty [data-p-follow]').evaluateAll(els => els.map(el => el.dataset.pFollow));
    assert.deepEqual(ufIds, info.ufExpected, `suggestions follow ${info.otherUf} sorted by name`);
    assert.deepEqual(await page.locator('#home-following [data-p-follow]').evaluateAll(els => els.map(el => el.dataset.pFollow)), ufIds);
    assert.ok(!ufIds.includes(info.topId), 'empty state does not offer the top spender when another UF is selected');

    await page.locator('#scope-chip [data-action=reset]').click();
    await selectPerson(page, 'compare-a', info.topId);
    await selectPerson(page, 'compare-b', info.otherId);
    await page.locator(`#comparacao [data-p-follow="${info.topId}"]`).click();
    assert.equal(await page.locator('#acompanhar .follow-new').count(), 0, 'newly followed deputy has no novo badge');
    assert.equal(await page.locator('#acompanhar .follow-news').count(), 0, 'no news list right after following');
    await page.waitForFunction(({ id, latest }) => {
      const entry = JSON.parse(localStorage.getItem('clareia-last-visit'))?.people?.[id];
      return entry && entry.year === latest && Array.isArray(entry.months);
    }, { id: info.topId, latest: info.latest });

    await page.locator('#acompanhar [data-p=brief]').click();
    await page.waitForSelector('#detail[open] .brief-person');
    const briefText = await text(page.locator('#detail .brief-person'));
    assert.ok(briefText.includes(clean(info.topMoney)), `brief shows exact current-year total: ${briefText}`);
    assert.ok(briefText.includes(`Total em ${info.latest}`), `brief heading names the latest year: ${briefText}`);
    if (info.topComparable) assert.match(briefText, /(?:acima|abaixo) da média|Na média/, `brief compares with average: ${briefText}`);
    if (info.topCatLabel) assert.ok(briefText.includes(info.topCatLabel), `brief shows top category ${info.topCatLabel}: ${briefText}`);
    assert.ok(await page.locator('#detail .brief-person [data-p-event]').count() >= 1, 'brief keeps event buttons');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#detail').open);

    await page.evaluate(id => {
      const visit = JSON.parse(localStorage.getItem('clareia-last-visit'));
      visit.people[id].months = [];
      localStorage.setItem('clareia-last-visit', JSON.stringify(visit));
    }, info.topId);
    await page.reload();
    await page.waitForSelector('#saved-list .follow-new');
    assert.equal(await page.locator('#saved-list .follow-new').count(), 1, 'return visit shows novo badge');
    assert.match(await page.locator('#saved-list .follow-new').textContent(), /novo/i);
    const newsText = await text(page.locator('#acompanhar .follow-news'));
    assert.ok(newsText.includes('Novidades desde sua última visita'), `news list heading: ${newsText}`);
    assert.ok(newsText.includes(info.topName) && newsText.includes('novo mês publicado'), `news list names deputy and change: ${newsText}`);
    await page.waitForFunction(id => {
      const entry = JSON.parse(localStorage.getItem('clareia-last-visit'))?.people?.[id];
      return Array.isArray(entry?.months) && entry.months.length > 0;
    }, info.topId);

    await page.reload();
    await page.waitForSelector('.full-portal');
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('#acompanhar .follow-new').count(), 0, 'no novo badge on next visit without changes');
    assert.equal(await page.locator('#acompanhar .follow-news').count(), 0, 'no news list when nothing changed');

    await page.locator(`#saved-list [data-p-follow="${info.topId}"]`).click();
    const afterUnfollow = await page.evaluate(() => JSON.parse(localStorage.getItem('clareia-last-visit')));
    assert.equal(Object.hasOwn(afterUnfollow.people, info.topId), false, 'unfollow removes person from snapshot');

    if (info.noExerciseId) {
      await page.evaluate(id => {
        localStorage.setItem('clareia-favorites', JSON.stringify([id]));
      }, info.noExerciseId);
      await page.reload();
      await page.waitForSelector('.full-portal');
      await page.locator('#acompanhar [data-p=brief]').click();
      await page.waitForSelector('#detail[open] .brief-person');
      const noExText = await text(page.locator('#detail .brief-person'));
      assert.match(noExText, /sem dados/i, `noExercise deputy shows sem dados: ${noExText}`);
      assert.doesNotMatch(noExText, /R\$|%/, `noExercise deputy shows no money or percentage: ${noExText}`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#detail').open);
    }

    await page.locator('.footer [data-p=reset-saved]').click();
    assert.equal(await page.evaluate(() => localStorage.getItem('clareia-last-visit')), null, 'footer reset removes clareia-last-visit');
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});

check('acompanhar: timeline shows the full history of one person', async () => {
  const page = await at(1440);
  try {
    const info = await page.evaluate(async () => {
      const C = window.Clareia, D = window.ClareiaData;
      const years = D.years.map(y => Number(y.year)).sort((a, b) => a - b);
      if (years.length < 2) return { years };
      const json = async url => (await fetch(url)).json();
      const files = await Promise.all(years.map(async y => ({ year: y, index: await json(`${D.yearBase(y)}/index.json`), summary: await json(`${D.yearBase(y)}/summary.json`) })));
      const first = files[0], withData = new Set(first.index.scope.ids.filter(i => !(first.index.withoutData ?? []).includes(i)).map(String));
      const laterWithData = new Set(files.slice(1).flatMap(f => f.summary.people.filter(q => q.records > 0 || q.heldMonths?.length).map(q => String(q.id))));
      const candidates = C.byTotal().filter(p => !p.noExercise && withData.has(String(p.officialId)) && laterWithData.has(String(p.officialId)));
      const hasHeld = p => files.some(f => f.index.scope.ids.map(String).includes(String(p.officialId)) && (f.summary.people.find(q => String(q.id) === String(p.officialId))?.heldMonths ?? []).some(m => f.index.scope.months.includes(m)));
      const defaultId = C.byTotal()[0].id;
      const other = candidates.filter(p => p.id !== defaultId);
      const person = other.find(hasHeld) ?? candidates.find(hasHeld) ?? other[0] ?? candidates[0];
      return { years, id: person?.id, defaultId, official: person && String(person.officialId), held: Boolean(person && hasHeld(person)) };
    });
    needCase(info.years.length >= 2 && info.id, 'a person with data in the earliest published year and a later year');
    const tap = async locator => {
      await locator.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await locator.click();
    };
    const headings = page.locator('#timeline-list summary.timeline-year');
    const urls = [];
    if (info.id !== info.defaultId) {
      await page.locator('#timeline-person').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await headings.first().waitFor();
      await page.waitForLoadState('networkidle');
      page.on('request', request => urls.push(request.url()));
      await selectPerson(page, 'timeline-person', info.id);
    } else {
      page.on('request', request => urls.push(request.url()));
      await page.locator('#timeline-person').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    }
    await headings.first().waitFor();
    const scoped = urls.filter(url => /\/deputados\/\d+\/despesas\.json|\/atividade\/\d+\.json/.test(url));
    assert.ok(scoped.length > 0, 'the timeline fetched person files');
    for (const url of scoped) assert.ok(new RegExp(`/(?:deputados|atividade)/${info.official}(?:/|\\.json)`).test(url), `only the selected person is fetched: ${url}`);

    const heads = (await headings.allTextContents()).map(heading => Number(heading.match(/^\d{4}/)?.[0]));
    assert.deepEqual(heads, [...heads].sort((a, b) => b - a), 'year headings are newest first');
    assert.ok(heads.includes(info.years[0]), `earliest published year ${info.years[0]} is listed: ${heads}`);
    assert.ok(Math.max(...heads) <= info.years.at(-1), 'no year after the latest published');
    const months = page.locator('#timeline-list details.timeline-month');
    assert.equal(await page.locator('#timeline-list details.timeline-month[open]').count(), 1, 'only one month starts open');
    const openIndex = await months.evaluateAll(els => {
      const first = els[0].closest('details.timeline-year-group');
      const dated = els.filter(el => el.closest('details.timeline-year-group') === first && !el.querySelector('summary').textContent.startsWith('No ano'));
      return { open: dated.length ? els.indexOf(dated.at(-1)) : els.indexOf(els[0]), actual: els.findIndex(el => el.hasAttribute('open')) };
    });
    assert.equal(openIndex.actual, openIndex.open, 'the newest month of the newest year starts open');
    const yearGroups = page.locator('#timeline-list details.timeline-year-group');
    assert.equal(await page.locator('#timeline-list details.timeline-year-group[open]').count(), 1, 'only one year starts open');
    assert.equal(await yearGroups.first().getAttribute('open'), '', 'the newest year starts open');
    const closedYear = yearGroups.nth(1);
    assert.equal(await closedYear.getAttribute('open'), null, 'the older year starts closed');
    await tap(closedYear.locator('summary.timeline-year'));
    assert.equal(await closedYear.getAttribute('open'), '', 'clicking the summary opens the year');
    const olderMonths = closedYear.locator('details.timeline-month');
    await olderMonths.first().waitFor({ state: 'visible' });
    for (const month of await olderMonths.all()) assert.ok(await month.isVisible(), 'the older month is visible');

    const types = async () => new Set(await page.locator('#timeline-list .timeline-item').evaluateAll(els => els.map(el => el.dataset.type)));
    const before = await types();
    for (const type of ['votos', 'projetos', 'presenca']) await tap(page.locator(`[data-p=timeline-type][data-type=${type}]`));
    assert.deepEqual([...await types()], ['gastos'], 'the Gastos filter hides the other types');
    for (const type of ['votos', 'projetos', 'presenca']) await tap(page.locator(`[data-p=timeline-type][data-type=${type}]`));
    assert.deepEqual([...await types()].sort(), [...before].sort(), 'toggling back restores the other types');
    assert.deepEqual(page.errors, []);

    const votes = page.locator('#timeline-list .timeline-item[data-type=votos]');
    needCase(await votes.count() > 0, 'the selected person has votes in the timeline');
    const voteText = await votes.first().textContent();
    assert.match(voteText, /Voto:/);
    assert.match(voteText, /Aprovado|Rejeitado|resultado não publicado/);

    needCase(info.held, 'the data has a held month for a person with records');
    const heldYearIndex = await yearGroups.evaluateAll(els => els.findIndex(el =>
      [...el.querySelectorAll('details.timeline-month > summary')].some(s => s.textContent.includes('em revisão'))
    ));
    assert.ok(heldYearIndex >= 0, 'a held month reads em revisão');
    const heldYear = yearGroups.nth(heldYearIndex);
    if (await heldYear.getAttribute('open') === null) await tap(heldYear.locator('summary.timeline-year'));
    const heldSummary = heldYear.locator('details.timeline-month > summary', { hasText: 'em revisão' }).first();
    await heldSummary.waitFor({ state: 'visible' });
    assert.doesNotMatch(await text(heldSummary), /R\$/, 'a held month shows no amount');
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});

(async () => {
  browser = await chromium.launch({ headless: true });
  let failed = 0, ran = 0, skipped = 0;
  try {
    for (const { name, fn } of checks) {
      if (only && !name.toLowerCase().includes(only)) continue;
      ran++;
      try { await Promise.race([fn(), new Promise((_, reject) => setTimeout(() => reject(new Error('check timed out after 120 s')), 120e3).unref())]); console.log(`PASS ${name}`); }
      catch (error) {
        if (error instanceof NoCase) { skipped++; console.log(`SKIP ${name}\n  sem caso no dado: ${error.message}`); }
        else { failed++; console.log(`FAIL ${name}\n  ${String(error.message).split('\n').join('\n  ')}`); }
      }
      for (const page of browser.contexts().flatMap(context => context.pages())) await page.close().catch(() => {});
    }
  } finally { await browser.close(); }
  console.log(`${ran - failed - skipped} of ${ran - skipped} checks passed${skipped ? `, ${skipped} skipped (no case in the data)` : ''}`);
  if (failed) process.exitCode = 1;
})();
