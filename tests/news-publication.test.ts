import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {readNewsPublication} from '../src/news-publication.ts';
import {needsApproval} from '../src/news.ts';

const now = Date.parse('2026-12-10T14:00:00Z');
const generatedAt = new Date(now).toISOString();
const item = {
  topic: 'votacao', title: 'Câmara vota projeto', outlet: 'Agência Câmara',
  url: 'https://camara.example/noticia', publishedAt: generatedAt,
  outlets: ['Agência Câmara', 'Agência Brasil'],
};
const another = {...item, topic: 'politica', title: 'Planalto anuncia reforma ministerial', url: 'https://brasil.example/reforma'};

async function setup(t: import('node:test').TestContext) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'clareia-news-publication-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const run = async (name: string, carousel?: string) => {
    const dir = path.join(root, name);
    await fs.mkdir(dir);
    if (carousel !== undefined) await fs.writeFile(path.join(dir, 'carousel.json'), carousel);
  };
  return {root, run};
}

test('news publication keeps politics, strips invalid items and private fields, and uses the newest folder', async t => {
  const {root, run} = await setup(t);
  await run('news-20261210-1200', JSON.stringify({
    runId: 'private-run-id', generatedAt, items: [
      {...item, url: 'http://camara.example/noticia'},
      {...item, topic: 'fora-do-escopo'},
      {...item, sources: [{outlet: 'Agência Brasil', url: 'https://brasil.example/noticia'}]},
      {...another, sources: []},
    ],
  }));
  await run('news-20261210-1100', JSON.stringify({generatedAt, items: [another, another]}));
  await fs.writeFile(path.join(root, 'news-20261210-1300'), 'file');
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, another]}});
});

test('news publication omits a stale newest run even when the older folder has fresh news', async t => {
  const {root, run} = await setup(t);
  await run('news-20261210-1100', JSON.stringify({generatedAt, items: [item, another]}));
  const expired = new Date(now - 72 * 3600e3 - 1).toISOString();
  await run('news-20261210-1200', JSON.stringify({generatedAt: expired, items: [item, another]}));
  assert.deepEqual(await readNewsPublication(root, now), {reason: 'coleta com mais de 72 h'});
});

test('news publication holds justica items until their URL is approved', async t => {
  const {root, run} = await setup(t);
  const court = {...item, topic: 'justica', title: 'PF prende deputado', url: 'https://brasil.example/pf'};
  await run('news-20261210-1200', JSON.stringify({generatedAt, items: [item, court, another]}));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, another]}});
  await fs.writeFile(path.join(root, 'approved.json'), JSON.stringify([court.url]));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, court, another]}});
  await run('news-20261210-1300', JSON.stringify({generatedAt, items: [item, court, another]}));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, court, another]}}, 'approval outlives a new collection');
});

test('news publication holds crime headlines filed under other topics until approved', async t => {
  const {root, run} = await setup(t);
  const arrest = {...item, topic: 'projeto', title: 'Deputado Fulano é preso pela PF', url: 'https://brasil.example/preso'};
  const cassation = {...item, topic: 'votacao', title: 'Câmara aprova cassação de deputado condenado por corrupção', url: 'https://brasil.example/cassacao'};
  await run('news-20261210-1200', JSON.stringify({generatedAt, items: [item, arrest, cassation, another]}));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, another]}});
  await fs.writeFile(path.join(root, 'approved.json'), '{broken');
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, another]}}, 'a broken approved.json approves nothing');
});

test('news publication requires two valid items', async t => {
  const {root, run} = await setup(t);
  await run('news-20261210-1200', JSON.stringify({generatedAt, items: [item, {...another, url: 'javascript:alert(1)'}]}));
  assert.deepEqual(await readNewsPublication(root, now), {reason: 'menos de 2 itens válidos'});
});

test('news publication handles empty roots and unreadable or invalid carousel files', async t => {
  const {root, run} = await setup(t);
  assert.deepEqual(await readNewsPublication(root, now), {reason: 'nenhuma pasta de coleta'});
  await run('news-20261210-1100');
  assert.deepEqual(await readNewsPublication(root, now), {reason: 'carousel.json ilegível ou inválido'});
  await run('news-20261210-1200', '{');
  assert.deepEqual(await readNewsPublication(root, now), {reason: 'carousel.json ilegível ou inválido'});
  await run('news-20261210-1300', JSON.stringify({generatedAt: 'bad date', items: []}));
  assert.deepEqual(await readNewsPublication(root, now), {reason: 'carousel.json inválido'});
});

test('news publication holds accusations, attacks, opinion and voting polls until approved', async t => {
  const {root, run} = await setup(t);
  const harmful = [
    'Polícia prende deputado em Brasília', 'Deputado é detido em aeroporto', 'Senador é alvo de busca e apreensão',
    'Deputada acusa colega de assédio na Câmara', 'Deputado agride jornalista no plenário', 'Senador é suspeito de receber propina',
    'Deputado desviou verba de gabinete', 'Esquema de rachadinha envolve gabinete de senador', 'Conselho vota cassação de deputado',
    'Deputado vira réu no Supremo', 'PGR denuncia senador', 'Deputado chama ministro de ladrão', 'Senador ataca presidente da Câmara',
    'Vídeo de deputado com fala racista repercute', 'Farra das passagens no Senado', 'Golpe no Congresso: oposição reage',
    'Justiça manda deputado indenizar colega', 'Deputado é flagrado dormindo em sessão', 'Opinião: Câmara erra ao votar projeto',
    'Datafolha: Lula lidera intenção de voto', 'Deputado dá soco em colega no plenário', 'Senador é pego com dinheiro na cueca',
  ].map((title, n) => ({...item, title, url: `https://brasil.example/${n}`}));
  const column = {...item, title: 'O que esperar da Câmara', url: 'https://brasil.example/colunas/fulano/camara'};
  for (const held of [...harmful, column]) {
    await fs.rm(path.join(root, 'news-20261210-1200'), {recursive: true, force: true});
    await run('news-20261210-1200', JSON.stringify({generatedAt, items: [item, held, another]}));
    assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, another]}}, held.title);
  }
});

test('news publication keeps ordinary legislative headlines', async t => {
  const {root, run} = await setup(t);
  const items = [
    'Senado aprova orçamento anual', 'Congresso votou a reforma tributária', 'Emendas de relator ganham código único',
    'Pauta da semana inclui audiência pública', 'Câmara aprova PEC da segurança em primeiro turno', 'Deputados apresentam projeto sobre a Mata Atlântica',
  ].map((title, n) => ({...item, topic: ['votacao', 'projeto', 'agenda'][n % 3], title, url: `https://camara.example/noticia/${n}`}));
  await run('news-20261210-1200', JSON.stringify({generatedAt, items}));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items}});
});

test('the hold rule covers the other forms of a word, and not the words that only look like it', () => {
  for (const title of [
    'Deputado Fulano agrediu jornalista na Câmara', 'Jornalista é agredido por deputado Fulano', 'Câmara cassou o mandato de Fulano',
    'Deputados cassados recorrem ao plenário', 'Corregedor quer prender deputado Fulano', 'Corregedoria investigou deputado Fulano por dois anos',
    'Deputado Fulano vai acusar ministro na CPI', 'Relator quer condenar deputado Fulano no Conselho de Ética', 'Câmara afasta deputado Fulano por 60 dias',
    'Deputado Fulano foi atacado por colega', 'Ministra foi chamada de burra por deputado Fulano', 'Senador Fulano desviaria emendas, diz relatório',
    'Deputado Fulano nega ter recebido dinheiro de empresário', 'Conselho de Ética abre processo contra deputado Fulano', 'Deputado é alvo no Conselho de Ética',
    'Deputado Fulano é suspenso por 30 dias', 'Deputado Fulano é expulso do PL', 'Senador responde por violência sexual', 'Deputado bateu na ex-mulher',
    'Deputado Fulano espancou vizinho', 'Senador atirou em vizinho', 'Deputado mata ciclista em Brasília', 'Senador roubou dinheiro público, diz colega',
    'Paraná Pesquisas: Lula tem 40% e governador 35%', 'Pesquisa Ipec mostra Lula à frente', 'AtlasIntel: aprovação de Lula cai', 'Aprovação do governo sobe para 45%',
    'Senador Sicrano é traidor, diz líder', 'Fala de deputada sobre mulheres gera revolta',
  ]) assert.equal(needsApproval(title), true, title);
  for (const title of [
    'Câmara aprova suspensão do pagamento da dívida do Rio Grande do Sul', 'Senado vota projeto que libera cassinos', 'Comissão debate poluição acústica nas cidades',
    'Câmara aprova projeto contra a violência nas escolas', 'Senado aprova proteção da Mata Atlântica', 'Emenda leva asfalto à Zona da Mata',
    'Congresso analisa imposto do leite condensado', 'Câmara aprova regra para agregados familiares',
  ]) assert.equal(needsApproval(title), false, title);
});

test('a headline about one named politician is always held, and so are the words that dodge the older list', () => {
  for (const title of [
    'Senador comprou votos na eleição, diz ex-assessor', 'Deputado Fulano embolsou diárias sem viajar, aponta relatório', 'Deputado mandou emenda Pix para cidade governada pelo irmão',
    'Senador Fulano é incompetente e deveria renunciar ao mandato, diz líder', 'Lula humilha Congresso e impõe derrota à oposição', 'Tribunal mantém pena de senador por compra de votos',
    'Vexame: Câmara aprova aumento do próprio salário de madrugada', 'Bate-boca entre deputados interrompe votação na Câmara', 'Câmara gasta R$ 3 milhões com lagosta e vinho para deputados',
    'Deputados trocam empurrões em sessão da Câmara', 'Depu\u00adtados são pre\u00adsos em Brasília', 'Ｄｅｐｕｔａｄｏ vota projeto',
  ]) assert.equal(needsApproval(title), true, title);
  for (const title of [
    'Deputados aprovam urgência para projeto do piso da enfermagem', 'Medida provisória abre crédito de R$ 3 bilhões para precatórios', 'Orçamento de 2027 segue para sanção',
    'Governo libera R$ 2 bilhões em emendas parlamentares antes do recesso', 'Senado aprova projeto que facilita doação de órgãos',
  ]) assert.equal(needsApproval(title), false, title);
});

test('only a headline that starts with an institution or its work goes out unread', () => {
  for (const title of [
    'Fulano de Tal passa mal no último dia de votação na Câmara', 'Beltrano diz que Sicrano teve "momento de ciúmes"', 'Senado: Fulana declara apoio a Beltrano', 'Quem é Fulano de Tal, anunciado para a Defesa',
    'Congresso republicano desafia Trump e derruba veto', 'Câmara Legislativa do DF aprova socorro a banco', 'Câmara Municipal de São Paulo aprova projeto', 'Aeroportos terão alertas neste fim de ano',
  ]) assert.equal(needsApproval(title), true, title);
  for (const title of ['A Câmara aprova projeto', 'Congresso Nacional aprova Orçamento 2027', 'Lei permite usar vale-cultura em eventos esportivos', 'PL 10/2025 vai a votação no Senado', 'Comissão debate regras para emendas Pix'])
    assert.equal(needsApproval(title), false, title);
});

test('a headline about an institution is held when it names a person or takes a side', () => {
  for (const title of [
    'MP cobra de prefeito explicações sobre licitação da Câmara', 'MP quer que Fulano de Tal devolva verbas de gabinete', 'Emenda Pix de Fulano de Tal bancou show na cidade do irmão',
    'Senado paga auxílio-moradia a Fulano de Tal, que tem mansão em Brasília', 'Câmara aprova punição a Fulano de Tal por fala em plenário', 'Governo Fulano paga R$ 10 milhões em licitação',
    'Planalto vê traição de Beltrano em votação na Câmara', 'Senado - Fulano declara apoio', 'Senado | Fulano declara apoio', 'Senado–Fulano: a disputa', "Câmara ouve d'Ávila sobre projeto", 'Senado aprova projeto do PT',
    'Câmara dos horrores aprova anistia na madrugada', 'PEC da impunidade é aprovada pela Câmara', 'Governo compra apoio de deputados com emendas parlamentares',
  ]) assert.equal(needsApproval(title), true, title);
  for (const title of [
    'MP 1.300 perde a validade no Congresso', 'Câmara dos Deputados aprova isenção do Imposto de Renda', 'Senado aprova Lei de Diretrizes Orçamentárias', 'Comissão do Senado debate reajuste do Bolsa Família e do INSS', 'Governo libera R$ 2 bilhões para o SUS',
  ]) assert.equal(needsApproval(title), false, title);
});

test('the hold rule reads opinion pages from the URL', () => {
  for (const url of [
    'https://www.estadao.com.br/politica/blog-do-fulano/camara/', 'https://www.estadao.com.br/politica/coluna-do-estadao/camara/', 'https://jovempan.example/opiniao-jovem-pan/camara',
    'https://www.gazetadopovo.com.br/vozes/fulano/camara/', 'https://www.poder360.com.br/analise/camara/', 'https://www.metropoles.com/colunas/grande-angular/camara', 'https://www.cnnbrasil.com.br/forum-opiniao/camara/', 'https://piaui.folha.uol.com.br/camara/',
  ]) assert.equal(needsApproval('O que esperar da Câmara', url), true, url);
  for (const url of [
    'https://g1.globo.com/politica/noticia/2026/12/28/camara.ghtml', 'https://www1.folha.uol.com.br/poder/2026/12/camara.shtml', 'https://www.estadao.com.br/politica/camara/',
    'https://www.camara.leg.br/noticias/1-camara/', 'https://www12.senado.leg.br/noticias/materias/2026/12/28/senado',
  ]) assert.equal(needsApproval('Câmara vota projeto', url), false, url);
});

test('news publication never shows a blocked URL, even an approved one, and stops when the list is unreadable', async t => {
  const {root, run} = await setup(t), third = {...item, topic: 'agenda', title: 'Pauta da semana', url: 'https://camara.example/pauta'};
  await run('news-20261210-1200', JSON.stringify({generatedAt, items: [item, another, third]}));
  await fs.writeFile(path.join(root, 'approved.json'), JSON.stringify([another.url]));
  await fs.writeFile(path.join(root, 'blocked.json'), JSON.stringify([another.url]));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [item, third]}});
  for (const broken of ['{', '{}', '[1]']) {
    await fs.writeFile(path.join(root, 'blocked.json'), broken);
    assert.deepEqual(await readNewsPublication(root, now), {reason: 'blocked.json ilegível ou inválido'}, broken);
  }
});

test('news publication shows two items per topic at most, also when held ones were approved', async t => {
  const {root, run} = await setup(t), politics = ['Lula ataca Congresso', 'Datafolha: Lula lidera', 'Governo federal anuncia reforma', 'Planalto fecha acordo']
    .map((title, n) => ({...another, title, url: `https://brasil.example/${n}`}));
  await run('news-20261210-1200', JSON.stringify({generatedAt, items: [...politics, item]}));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [politics[2], politics[3], item]}});
  await fs.writeFile(path.join(root, 'approved.json'), JSON.stringify([politics[0].url]));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items: [politics[0], politics[2], item]}});
});
