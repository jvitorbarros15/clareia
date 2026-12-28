import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

type Item = {label: string; text?: string};
type Group = {label: string; items: Item[]};
const sandbox = {} as {ClareiaSearch: {match(query: string, groups: Record<string, Item[]>): Group[]}};
runInNewContext(await readFile(new URL('../real/search.js', import.meta.url), 'utf8'), sandbox);
const {match} = sandbox.ClareiaSearch;
const names = {Deputados: [{label: 'João Silva'}, {label: 'Jair Bolsonaro'}]};

test('search matches accents, case and prefixes in every query word', () => {
  for (const query of ['joao', 'JOÃO SIL', 'jo sil', 'sil joão']) {
    assert.equal(match(query, names)[0]?.items[0].label, 'João Silva');
  }
  assert.equal(match('bols', names)[0]?.items[0].label, 'Jair Bolsonaro');
  assert.equal(match('joao outro', names).length, 0);
  assert.equal(match(' ', names).length, 0);
});

test('search permits one edit per long word, including an unfinished last word', () => {
  for (const query of ['bolsonro', 'bolssonaro', 'bolsonxro', 'bolosnaro', 'bolsno', 'bolsonro jair']) {
    assert.equal(match(query, names)[0]?.items[0].label, 'Jair Bolsonaro', query);
  }
  assert.equal(match('bolsxxaro', names).length, 0);
  assert.equal(match('jxo', names).length, 0);
  assert.equal(match('joao siv', names).length, 0);
  assert.equal(match('2024', {Projetos: [{label: 'PL 1/2025'}]}).length, 0);
});

test('search ranks exact hits first, omits empty groups and caps groups and total', () => {
  const items = ['Silvério', 'Silva', 'Sílv', 'Sivl', 'Silvana', 'Silvânia', 'Silvano'].map(label => ({label}));
  assert.equal(match('silv', {Deputados: items})[0].items.length, 5);
  const groups = match('silv', {Deputados: items, Senadores: items, Partidos: items, Estados: items, Projetos: items, Votações: items, Outro: [{label: 'Acre'}]});
  assert.equal(groups.length, 6);
  assert.ok(groups.every(group => group.items[0].label === 'Sílv' && group.items.length <= 5));
  assert.equal(groups.reduce((total, group) => total + group.items.length, 0), 20);
});

test('a senator listed in several years shows the most recent first', () => {
  const Senadores = [2023, 2026, 2024].map(ano => ({ kind: 'senador', id: 1, ano, name: 'Flávio Bolsonaro', label: `Flávio Bolsonaro · ${ano}` }));
  assert.deepEqual([...match('flavio bolsonaro', { Senadores })[0].items.map(i => (i as Item & {ano: number}).ano)], [2026, 2024, 2023]);
});
