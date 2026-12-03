import test, {mock} from 'node:test';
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
const closing = readFileSync(new URL('../migrations/0003_close_polls.sql', import.meta.url), 'utf8');
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
// The only global fetch the Worker makes is the Turnstile check; "human" is the one token it accepts here.
const siteverify = mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
  assert.equal(url, SITEVERIFY);
  return Response.json({success: (init!.body as URLSearchParams).get('response') === 'human', hostname: 'clareia.org', action: 'poll'});
});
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
  sqlite.exec(closing);
  function prepare(query: string, params: string[] = []) {
    const run = () => sqlite.prepare(query).all(...params);
    return {bind: (...values: string[]) => prepare(query, values), run, first: async <T>() => (run()[0] as T) ?? null};
  }
  const gotKeys: string[] = [];
  const voteKeys: string[] = [];
  let limited = false;
  let voteLimit: number | Error = Infinity;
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
    POLL_VOTE_RATE_LIMIT: {limit: async ({key}) => {
      voteKeys.push(key);
      if (voteLimit instanceof Error) throw voteLimit;
      return {success: voteKeys.length <= voteLimit};
    }},
    POLL_RATE_SECRET: 'local-test-secret',
    TURNSTILE_SECRET: 'turnstile-test-secret',
  };
  return {sqlite, env, gotKeys, voteKeys, limit: () => {limited = true;}, limitVotes: (limit: number | Error) => {voteLimit = limit;}};
}

function request(id = 'v1', token?: string, choice?: string, site = origin) {
  const headers = new Headers({'CF-Connecting-IP': '192.0.2.5', Origin: site});
  if (token) headers.set('X-Poll-Token', token);
  if (choice) {
    headers.set('X-Poll-Choice', choice);
    headers.set('X-Turnstile-Token', 'human');
  }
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
  const {env, sqlite, voteKeys} = setup();
  t.after(() => sqlite.close());
  const requests = Array.from({length: 8}, () => worker.fetch(request('v1', tokenA, 'yes'), env));
  for (const response of await Promise.all(requests)) assert.deepEqual(await response.json(), {choice:'yes', yes:1, no:0, revision:1});
  assert.equal(voteKeys.length, 8);
  const switches = Array.from({length: 8}, () => worker.fetch(request('v1', tokenA, 'no'), env));
  for (const response of await Promise.all(switches)) assert.deepEqual(await response.json(), {choice:'no', yes:0, no:1, revision:2});
  assert.deepEqual(await (await worker.fetch(request('v1'), env)).json(), {choice:null, yes:0, no:1});
  assert.deepEqual(await (await worker.fetch(request('v1', tokenB), env)).json(), {choice:null, yes:0, no:1});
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
  const {env, sqlite, limit, voteKeys} = setup();
  t.after(() => sqlite.close());
  assert.equal((await worker.fetch(request('v1', tokenA, 'yes'), env)).status, 200);
  limit();
  const blocked = await worker.fetch(request('v1', tokenA, 'no'), env);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('Retry-After'), '60');
  assert.equal((await worker.fetch(request('v1', tokenA), env)).status, 429, 'a read with a token is limited too');
  assert.equal((await worker.fetch(request('v1'), env)).status, 200);
  assert.equal(voteKeys.length, 1);
  assert.deepEqual({...sqlite.prepare('SELECT yes, no, revision FROM poll_totals').get()}, {yes:1, no:0, revision:1});
});

test('the vote limiter caps POST attempts while a GET still reaches the existing limiter', async t => {
  const {env, sqlite, gotKeys, voteKeys, limitVotes} = setup();
  t.after(() => sqlite.close());
  t.mock.timers.enable({apis: ['Date']});
  limitVotes(4);
  for (const token of [tokenA, tokenB, 'c'.repeat(64), 'd'.repeat(64)]) {
    assert.equal((await worker.fetch(request('v1', token, 'yes'), env)).status, 200);
  }
  const checks = siteverify.mock.callCount();
  const blocked = await worker.fetch(request('v1', 'e'.repeat(64), 'yes'), env);
  assert.equal(blocked.status, 429);
  assert.deepEqual(await blocked.json(), {error: 'rate_limit'});
  assert.equal(blocked.headers.get('Retry-After'), '60');
  assert.equal(siteverify.mock.callCount(), checks);
  assert.equal((await worker.fetch(request('v1', tokenA), env)).status, 200);
  assert.equal(gotKeys.length, 6);
  assert.deepEqual(voteKeys, gotKeys.slice(0, 5));
  for (const key of voteKeys) assert.match(key, /^[0-9a-f]{64}$/);
});

test('a vote limiter failure returns 503 before siteverify', async t => {
  const {env, sqlite, gotKeys, voteKeys, limitVotes} = setup();
  t.after(() => sqlite.close());
  t.mock.method(console, 'error', () => {});
  limitVotes(new Error('vote limiter is down'));
  const checks = siteverify.mock.callCount();
  const response = await worker.fetch(request('v1', tokenA, 'yes'), env);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {error: 'unavailable'});
  assert.equal(siteverify.mock.callCount(), checks);
  assert.equal(gotKeys.length, 1);
  assert.deepEqual(voteKeys, gotKeys);
});

test('only POST requires the vote limiter binding', async t => {
  const {env, sqlite, gotKeys} = setup();
  t.after(() => sqlite.close());
  delete env.POLL_VOTE_RATE_LIMIT;
  const response = await worker.fetch(request('v1', tokenA, 'yes'), env);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {error: 'unavailable'});
  assert.equal((await worker.fetch(request('v1', tokenA), env)).status, 200);
  assert.equal(gotKeys.length, 1);
});

test('the rate limit counts an IPv6 /64 as one visitor and an IPv4 address by itself', async t => {
  const {env, sqlite, gotKeys} = setup();
  t.after(() => sqlite.close());
  t.mock.timers.enable({apis: ['Date']});
  for (const ip of ['2001:db8:1:2::1', '2001:0DB8:0001:0002:ffff:ffff:ffff:ffff', '2001:db8:1:3::1', '::1', '192.0.2.5', '192.0.2.6']) {
    const read = request('v1', tokenA);
    read.headers.set('CF-Connecting-IP', ip);
    assert.equal((await worker.fetch(read, env)).status, 200);
  }
  assert.equal(gotKeys[0], gotKeys[1]);
  assert.equal(new Set(gotKeys).size, 5);
});

test('a ballot without Origin is refused and other methods get 405', async t => {
  const {env, sqlite, gotKeys} = setup();
  t.after(() => sqlite.close());
  const ballot = request('v1', tokenA, 'yes');
  ballot.headers.delete('Origin');
  assert.equal((await worker.fetch(ballot, env)).status, 403);
  for (const method of ['OPTIONS', 'PUT']) {
    const response = await worker.fetch(new Request(`${origin}/api/enquetes/v1`, {method, headers: {Origin: origin}}), env);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('Allow'), 'GET, POST');
  }
  assert.deepEqual(gotKeys, []);
  assert.equal(sqlite.prepare('SELECT * FROM poll_receipts').all().length, 0);
});

test('a database failure answers 503 and logs the reason', async t => {
  const {env, sqlite} = setup();
  t.after(() => sqlite.close());
  const logged = t.mock.method(console, 'error', () => {});
  env.POLLS = {prepare: () => { throw new Error('D1 is down'); }, batch: async () => { throw new Error('D1 is down'); }};
  for (const choice of [undefined, 'yes']) {
    const response = await worker.fetch(request('v1', tokenA, choice), env);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {error: 'unavailable'});
  }
  assert.equal(logged.mock.callCount(), 2);
  assert.match(String(logged.mock.calls[0].arguments[0]), /D1 is down/);
});

test('a ballot needs a Turnstile token that Cloudflare confirms', async t => {
  const {env, sqlite, voteKeys} = setup();
  t.after(() => sqlite.close());
  const checks = siteverify.mock.callCount();
  const missing = request('v1', tokenA, 'yes');
  missing.headers.delete('X-Turnstile-Token');
  assert.equal((await worker.fetch(missing, env)).status, 403);
  assert.equal(siteverify.mock.callCount(), checks, 'a missing token is refused without asking Cloudflare');
  const invalid = request('v1', tokenA, 'yes');
  invalid.headers.set('X-Turnstile-Token', 'robot');
  assert.equal((await worker.fetch(invalid, env)).status, 403);
  assert.equal(siteverify.mock.callCount(), checks + 1);
  assert.equal(voteKeys.length, 1);
  assert.equal(sqlite.prepare('SELECT * FROM poll_receipts').all().length, 0);

  assert.equal((await worker.fetch(request('v1', tokenA, 'yes'), env)).status, 200);
  const sent = siteverify.mock.calls.at(-1)!.arguments[1]!.body as URLSearchParams;
  assert.deepEqual(Object.fromEntries(sent), {secret: 'turnstile-test-secret', response: 'human', remoteip: '192.0.2.5'});
  assert.equal(sqlite.prepare('SELECT * FROM poll_receipts').all().length, 1);
  assert.equal((await worker.fetch(request('v1', tokenA), env)).status, 200);
  assert.equal(siteverify.mock.callCount(), checks + 2, 'reads need no Turnstile token');
  assert.equal((await worker.fetch(request('v1', tokenA, 'yes'), {...env, TURNSTILE_SECRET: undefined})).status, 503);
});

test('Turnstile must confirm both an allowed hostname and the poll action', async t => {
  const {env, sqlite} = setup();
  t.after(() => sqlite.close());
  for (const answer of [
    {hostname: 'example.com', action: 'poll'},
    {hostname: 'clareia.org', action: 'test'},
    {action: 'poll'},
    {hostname: 'clareia.org'},
  ]) {
    siteverify.mock.mockImplementationOnce(async () => Response.json({success: true, ...answer}));
    const response = await worker.fetch(request('v1', tokenA, 'yes'), env);
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), {error: 'turnstile'});
  }
  assert.equal(sqlite.prepare('SELECT * FROM poll_receipts').all().length, 0);
});

test('only an exact public dummy Turnstile secret skips hostname and action checks', async t => {
  const {env, sqlite} = setup();
  t.after(() => sqlite.close());
  const answer = {success: true, hostname: 'example.com', action: 'test'};
  siteverify.mock.mockImplementationOnce(async () => Response.json(answer));
  env.TURNSTILE_SECRET = '1x0000000000000000000000000000000AA';
  assert.equal((await worker.fetch(request('v1', tokenA, 'yes'), env)).status, 200);

  siteverify.mock.mockImplementationOnce(async () => Response.json(answer));
  env.TURNSTILE_SECRET = '1x00000000000000000000000000000000000AA';
  const response = await worker.fetch(request('v1', tokenB, 'yes'), env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {error: 'turnstile'});
  assert.equal(sqlite.prepare('SELECT * FROM poll_receipts').all().length, 1);
});

test('closing a poll deletes its receipts, keeps the totals and takes no new ballots', async t => {
  const {env, sqlite} = setup();
  t.after(() => sqlite.close());
  await worker.fetch(request('v1', tokenA, 'yes'), env);
  await worker.fetch(request('v1', tokenB, 'no'), env);
  await worker.fetch(request('v2', tokenA, 'no'), env);
  const close = sqlite.prepare('INSERT INTO poll_totals (vote_id, yes, no, closed) VALUES (?, 0, 0, 1) ON CONFLICT (vote_id) DO UPDATE SET closed = 1');
  close.run('v1');
  assert.deepEqual(sqlite.prepare('SELECT vote_id FROM poll_receipts').all().map(row => row.vote_id), ['v2']);
  assert.deepEqual(await (await worker.fetch(request('v1', tokenA), env)).json(), {choice: null, yes: 1, no: 1});
  assert.deepEqual(await (await worker.fetch(request('v1'), env)).json(), {choice: null, yes: 1, no: 1});
  const late = await worker.fetch(request('v1', tokenA, 'no'), env);
  assert.equal(late.status, 409);
  assert.deepEqual(await late.json(), {error: 'closed'});
  assert.deepEqual({...sqlite.prepare("SELECT yes, no, closed FROM poll_totals WHERE vote_id = 'v1'").get()}, {yes:1, no:1, closed:1});
  assert.deepEqual(await (await worker.fetch(request('v2', tokenA), env)).json(), {choice:'no', yes:0, no:1, revision:1});
});

test('a visitor without a token reads only the totals, from the edge cache while it is fresh', async t => {
  const {env, sqlite, gotKeys, limit} = setup();
  const stored = new Map<string, Response>();
  const scope = globalThis as {caches?: unknown};
  scope.caches = {default: {
    match: async (key: string) => stored.get(key)?.clone(),
    put: async (key: string, response: Response) => { stored.set(key, response); },
  }};
  t.after(() => { delete scope.caches; sqlite.close(); });
  const read = async (id: string, query = '') => {
    const response = await worker.fetch(new Request(`${origin}/api/enquetes/${id}${query}`, {headers: {'CF-Connecting-IP': '192.0.2.5'}}), env);
    assert.equal(response.headers.get('Cache-Control'), 'no-store', 'the browser must not reuse this answer for a read with a token');
    return response.json();
  };
  assert.deepEqual(await read('v2'), {choice: null, yes: 0, no: 0});
  assert.equal(stored.get(`${origin}/api/enquetes/v2`)!.headers.get('Cache-Control'), 'max-age=30');
  await worker.fetch(request('v1', tokenA, 'yes'), env);
  await worker.fetch(request('v1', tokenB, 'no'), env);
  await worker.fetch(request('v1', 'c'.repeat(64), 'yes'), env);
  assert.deepEqual(await read('v1'), {choice: null, yes: 2, no: 1});
  assert.equal((await worker.fetch(new Request(`${origin}/api/enquetes/unpublished`), env)).status, 404);
  assert.deepEqual([...stored.keys()], [`${origin}/api/enquetes/v2`, `${origin}/api/enquetes/v1`]);

  const limiterCalls = gotKeys.length;
  env.POLLS = {prepare: () => assert.fail('a cached read must not reach D1'), batch: async () => assert.fail('unexpected batch')};
  assert.deepEqual(await read('v1', '?x=1'), {choice: null, yes: 2, no: 1}, 'a query string does not skip the cache');
  assert.equal(gotKeys.length, limiterCalls, 'a cached read does not spend the rate limit');

  stored.clear();
  limit();
  assert.deepEqual(await read('v1'), {choice: null}, 'a limited visitor gets the vote buttons without totals and without D1');
});

test('totals that cannot be read leave a visitor without a token able to vote', async t => {
  const {env, sqlite} = setup();
  t.after(() => sqlite.close());
  const logged = t.mock.method(console, 'error', () => {});
  env.POLLS = {prepare: () => { throw new Error('D1 is down'); }, batch: async () => { throw new Error('D1 is down'); }};
  const response = await worker.fetch(request('v1'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {choice: null});
  assert.match(String(logged.mock.calls[0].arguments[0]), /D1 is down/);
  const noAddress = await worker.fetch(new Request(`${origin}/api/enquetes/v1`), env);
  assert.deepEqual(await noAddress.json(), {choice: null});
  assert.equal(logged.mock.callCount(), 1);
});
