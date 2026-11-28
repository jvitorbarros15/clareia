import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker/index.ts';
import type {PollEnv} from '../worker/polls.ts';

const origin = 'https://clareia.example';
const base = 'data/0123456789ab';
const tokenA = 'a'.repeat(64), tokenB = 'b'.repeat(64);
const schema = readFileSync(new URL('../migrations/0001_public_polls.sql', import.meta.url), 'utf8');
const voteChanges = readFileSync(new URL('../migrations/0002_allow_poll_vote_changes.sql', import.meta.url), 'utf8');
const assets = {fetch: async (request: Request) => {
  const {pathname} = new URL(request.url);
  if (pathname === '/manifest.json') return Response.json({base});
  if (pathname === `/${base}/votacoes/index.json`) {
    return Response.json({schema: 'clareia.party-votes-index.v1', votes: [{id:'v1'}, {id:'v2'}]});
  }
  return new Response(null, {status: 404});
}};

function setup(beforeUpgrade?: (sqlite: DatabaseSync) => void) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  beforeUpgrade?.(sqlite);
  sqlite.exec(voteChanges);
  function prepare(query: string, params: string[] = []) {
    const run = () => sqlite.prepare(query).all(...params);
    return {bind: (...values: string[]) => prepare(query, values), run, first: async <T>() => (run()[0] as T) ?? null};
  }
  const gotKeys: string[] = [];
  let limited = false;
  const env: PollEnv = {
    ASSETS: assets,
    POLLS: {prepare, batch: async <T>(statements: {first<T>(): Promise<T | null>}[]) => {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(statement => ({results: (statement as ReturnType<typeof prepare>).run() as T[]}));
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }},
    POLL_RATE_LIMIT: {limit: async ({key}) => {
      gotKeys.push(key);
      return {success: !limited};
    }},
    POLL_RATE_SECRET: 'local-test-secret',
  };
  return {sqlite, env, gotKeys, limit: () => {limited = true;}};
}

function request(id = 'v1', token?: string, choice?: string, site = origin) {
  const headers = new Headers({'CF-Connecting-IP': '192.0.2.5', Origin: site});
  if (token) headers.set('X-Poll-Token', token);
  if (choice) headers.set('X-Poll-Choice', choice);
  return new Request(`${origin}/api/enquetes/${id}`, {method: choice ? 'POST' : 'GET', headers});
}

test('only published polls accept same-origin valid ballots and write no raw token or IP', async t => {
  const {env, sqlite, gotKeys} = setup();
  t.after(() => sqlite.close());
  assert.equal((await worker.fetch(request('v1'), {ASSETS: assets})).status, 204);
  assert.equal((await worker.fetch(request('v1', tokenA, 'yes'), {ASSETS: assets})).status, 503);
  assert.equal((await worker.fetch(request('index', tokenA, 'yes'), env)).status, 404);
  assert.equal((await worker.fetch(request('unpublished', tokenA, 'yes'), env)).status, 404);
  assert.equal((await worker.fetch(request('v1', tokenA, 'yes', 'https://elsewhere.example'), env)).status, 403);
  assert.equal((await worker.fetch(request('v1', tokenA, 'invalid'), env)).status, 400);
  assert.equal((await worker.fetch(request('v1', 'bad-token', 'yes'), env)).status, 400);
  assert.deepEqual(gotKeys, []);
  const accepted = await worker.fetch(request('v1', tokenA, 'yes'), env);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.headers.get('Cache-Control'), 'no-store');
  assert.match(gotKeys[0], /^[0-9a-f]{64}$/);
  const [receipt] = sqlite.prepare('SELECT * FROM poll_receipts').all();
  assert.match(String(receipt.token_hash), /^[0-9a-f]{64}$/);
  assert.notEqual(receipt.token_hash, tokenA);
  assert.deepEqual(Object.keys(receipt), ['vote_id', 'token_hash', 'choice']);
  assert.equal(JSON.stringify(receipt).includes('192.0.2.5'), false);
});

test('concurrent retries count once and changes move the vote between sides in the same poll', async t => {
  const {env, sqlite} = setup();
  t.after(() => sqlite.close());
  const requests = Array.from({length: 8}, () => worker.fetch(request('v1', tokenA, 'yes'), env));
  for (const response of await Promise.all(requests)) assert.deepEqual(await response.json(), {choice:'yes', yes:1, no:0, revision:1});
  const switches = Array.from({length: 8}, () => worker.fetch(request('v1', tokenA, 'no'), env));
  for (const response of await Promise.all(switches)) assert.deepEqual(await response.json(), {choice:'no', yes:0, no:1, revision:2});
  assert.deepEqual(await (await worker.fetch(request('v1'), env)).json(), {choice:null});
  assert.deepEqual(await (await worker.fetch(request('v1', tokenB), env)).json(), {choice:null});
  assert.deepEqual(await (await worker.fetch(request('v1', tokenB, 'no'), env)).json(), {choice:'no', yes:0, no:2, revision:3});
  assert.deepEqual(await (await worker.fetch(request('v2', tokenA, 'no'), env)).json(), {choice:'no', yes:0, no:1, revision:1});
  assert.deepEqual(await (await worker.fetch(request('v1', tokenA, 'yes'), env)).json(), {choice:'yes', yes:1, no:1, revision:4});
  assert.deepEqual(await (await worker.fetch(request('v1', tokenA), env)).json(), {choice:'yes', yes:1, no:1, revision:4});
  assert.deepEqual(await (await worker.fetch(request('v1', tokenB), env)).json(), {choice:'no', yes:1, no:1, revision:4});
});

test('the change migration preserves votes recorded with the original schema', async t => {
  const {env, sqlite} = setup(db => {
    const hash = createHash('sha256').update(`v1:${tokenA}`).digest('hex');
    db.prepare("INSERT INTO poll_receipts (vote_id, token_hash, choice) VALUES ('v1', ?, 'yes')").run(hash);
  });
  t.after(() => sqlite.close());
  assert.deepEqual(await (await worker.fetch(request('v1', tokenA), env)).json(), {choice:'yes', yes:1, no:0, revision:0});
  assert.deepEqual(await (await worker.fetch(request('v1', tokenA, 'no'), env)).json(), {choice:'no', yes:0, no:1, revision:1});
});

test('rate-limited changes leave the previous vote and tally untouched', async t => {
  const {env, sqlite, limit} = setup();
  t.after(() => sqlite.close());
  assert.equal((await worker.fetch(request('v1', tokenA, 'yes'), env)).status, 200);
  limit();
  const blocked = await worker.fetch(request('v1', tokenA, 'no'), env);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('Retry-After'), '60');
  assert.deepEqual(await (await worker.fetch(request('v1', tokenA), env)).json(), {choice:'yes', yes:1, no:0, revision:1});
});
