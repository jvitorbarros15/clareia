import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {readNewsPublication} from '../src/news-publication.ts';

const now = Date.parse('2026-12-10T14:00:00Z');
const generatedAt = new Date(now).toISOString();
const item = {
  topic: 'votacao', title: 'Câmara vota projeto', outlet: 'Agência Câmara',
  url: 'https://camara.example/noticia', publishedAt: generatedAt,
  outlets: ['Agência Câmara', 'Agência Brasil'],
};
const another = {...item, topic: 'politica', title: 'Lula anuncia reforma ministerial', url: 'https://brasil.example/reforma'};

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
    'Pauta da semana inclui audiência pública', 'Câmara aprova PEC da segurança em primeiro turno', 'Deputado apresenta projeto sobre a Mata Atlântica',
  ].map((title, n) => ({...item, title, url: `https://camara.example/noticia/${n}`}));
  await run('news-20261210-1200', JSON.stringify({generatedAt, items}));
  assert.deepEqual(await readNewsPublication(root, now), {news: {generatedAt, items}});
});
