import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.ts';
import type {PollEnv} from '../worker/polls.ts';

test('published poll ids are cached by manifest base for 60 seconds', async t => {
  t.mock.timers.enable({apis: ['Date'], now: 0});
  const baseA = 'data/0123456789ab';
  const baseB = 'data/abcdef012345';
  const votesByPath = new Map([
    [`/${baseA}/votacoes/index.json`, [null, {id: 'v1'}, {id: 'v2'}]],
    [`/${baseB}/votacoes/index.json`, [{id: 'v3'}]],
  ]);
  let base = baseA;
  let manifestRequests = 0;
  let indexRequests = 0;
  let failNextIndex = false;
  const env: PollEnv = {
    ASSETS: {fetch: async (request) => {
      const {pathname} = new URL(request.url);
      if (pathname === '/manifest.json') {
        manifestRequests++;
        return Response.json({base});
      }
      const votes = votesByPath.get(pathname);
      assert.ok(votes, pathname);
      indexRequests++;
      if (failNextIndex) {
        failNextIndex = false;
        return new Response(null, {status: 500});
      }
      return Response.json({schema: 'clareia.party-votes-index.v1', votes});
    }},
    POLLS: {prepare: () => assert.fail('unexpected database query'), batch: async () => []},
    POLL_RATE_LIMIT: {limit: async () => ({success: true})},
    POLL_RATE_SECRET: 'test-rate-secret',
    TURNSTILE_SECRET: 'test-turnstile-secret',
  };
  const get = (id: string) => worker.fetch(new Request(`https://clareia.example/api/enquetes/${id}`), env);

  const first = await get('v1');
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), {choice: null});
  assert.equal((await get('v2')).status, 200);
  assert.equal(indexRequests, 1);
  assert.equal(manifestRequests, 2);

  assert.equal((await get('nope')).status, 404);
  assert.equal(indexRequests, 1);

  t.mock.timers.tick(59_999);
  assert.equal((await get('v1')).status, 200);
  assert.equal(indexRequests, 1);

  t.mock.timers.tick(1);
  assert.equal((await get('v1')).status, 200);
  assert.equal(indexRequests, 2);

  base = baseB;
  assert.equal((await get('v1')).status, 404);
  assert.equal((await get('v3')).status, 200);
  assert.equal(indexRequests, 3);

  failNextIndex = true;
  t.mock.timers.tick(60_000);
  assert.equal((await get('v3')).status, 404);
  assert.equal(indexRequests, 4);
  assert.equal((await get('v3')).status, 200);
  assert.equal(indexRequests, 5);
  assert.equal(manifestRequests, 9);
});
