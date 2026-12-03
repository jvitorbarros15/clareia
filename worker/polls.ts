type Statement = {
  bind(...values: string[]): Statement;
  first<T>(): Promise<T | null>;
};
type PollDatabase = {
  prepare(query: string): Statement;
  batch<T>(statements: Statement[]): Promise<{results: T[]}[]>;
};
export type PollEnv = {
  ASSETS: {fetch(request: Request): Promise<Response>};
  POLLS?: PollDatabase;
  POLL_RATE_LIMIT?: {limit(input: {key: string}): Promise<{success: boolean}>};
  POLL_VOTE_RATE_LIMIT?: {limit(input: {key: string}): Promise<{success: boolean}>};
  POLL_RATE_SECRET?: string;
  TURNSTILE_SECRET?: string;
};
type Result = {choice: 'yes' | 'no'; yes: number; no: number; revision: number};

const ID = /^[A-Za-z0-9._-]{1,128}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const RESULT = `SELECT r.choice, t.yes, t.no, t.revision
  FROM poll_receipts r JOIN poll_totals t USING (vote_id)
  WHERE r.vote_id = ? AND r.token_hash = ?`;
const TOTALS = 'SELECT yes, no FROM poll_totals WHERE vote_id = ?';
// Every visitor reads the totals before voting, so each Cloudflare location asks D1 at most once per poll in this window.
const TOTALS_TTL_SECONDS = 30;
type EdgeCache = {match(key: string): Promise<Response | undefined>; put(key: string, response: Response): Promise<void>};
const TURNSTILE_HOSTS = ['clareia.org', 'www.clareia.org', 'clareia.clareia.workers.dev'];
const TURNSTILE_DUMMY_SECRETS = ['1', '2', '3'].map(n => `${n}x0000000000000000000000000000000AA`);
const encode = (value: string) => new TextEncoder().encode(value);
const hex = (value: ArrayBuffer) => Array.from(new Uint8Array(value), n => n.toString(16).padStart(2,'0')).join('');
const json = (body: object, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, {status, headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers}});

// Published vote ids per manifest base, kept per Worker isolate so repeated requests skip the index fetch and parse.
const PUBLISHED_TTL_MS = 60_000;
let publishedCache: {base: string; expires: number; ids: Set<string>} | undefined;

async function isPublished(request: Request, assets: PollEnv['ASSETS'], id: string): Promise<boolean> {
  const manifest = await assets.fetch(new Request(new URL('/manifest.json', request.url)));
  if (!manifest.ok) return false;
  const {base} = await manifest.json() as {base?: string};
  if (typeof base !== 'string' || !/^data\/[0-9a-f]{12}$/.test(base)) return false;
  if (publishedCache && publishedCache.base === base && publishedCache.expires > Date.now()) return publishedCache.ids.has(id);
  const index = await assets.fetch(new Request(new URL(`/${base}/votacoes/index.json`, request.url)));
  if (!index.ok) return false;
  const {schema, votes} = await index.json() as {schema?: string; votes?: unknown[]};
  if (schema !== 'clareia.party-votes-index.v1' || !Array.isArray(votes)) return false;
  const ids = new Set<string>();
  for (const vote of votes) {
    const voteId = vote && typeof vote === 'object' ? (vote as {id?: unknown}).id : undefined;
    if (typeof voteId === 'string') ids.add(voteId);
  }
  if (index.status === 200) publishedCache = {base, expires: Date.now() + PUBLISHED_TTL_MS, ids};
  return ids.has(id);
}

async function rateKey(secret: string, ip: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const hour = Math.floor(Date.now() / 3_600_000);
  return hex(await crypto.subtle.sign('HMAC', key, encode(`${hour}:${rateUnit(ip)}`)));
}

// One IPv6 subscriber usually holds a whole /64, so the limit counts the prefix. IPv4 counts the full address.
function rateUnit(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail = ''] = ip.split('::');
  const start = head ? head.split(':') : [], end = tail ? tail.split(':') : [];
  const groups = [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end];
  return groups.slice(0, 4).map(group => parseInt(group, 16).toString(16)).join(':');
}

async function passesTurnstile(secret: string, response: string, ip: string): Promise<boolean> {
  const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({secret, response, remoteip: ip}),
  });
  if (!check.ok) return false;
  const answer = await check.json() as {success?: boolean; hostname?: string; action?: string};
  if (answer.success !== true) return false;
  if (TURNSTILE_DUMMY_SECRETS.includes(secret)) return true;
  return answer.action === 'poll' && typeof answer.hostname === 'string' && TURNSTILE_HOSTS.includes(answer.hostname);
}

export async function servePoll(request: Request, env: PollEnv): Promise<Response> {
  const url = new URL(request.url);
  const id = url.pathname.slice('/api/enquetes/'.length);
  if (!ID.test(id) || ['.', '..', 'index'].includes(id.toLowerCase())) return json({error: 'not_found'}, 404);
  if (request.method !== 'GET' && request.method !== 'POST') return json({error: 'method'}, 405, {Allow: 'GET, POST'});
  const {POLLS: db, POLL_RATE_LIMIT: limiter, POLL_RATE_SECRET: secret, TURNSTILE_SECRET: turnstileSecret} = env;
  const voteLimiter = env.POLL_VOTE_RATE_LIMIT;
  if (!db || !limiter || !secret || !turnstileSecret || (request.method === 'POST' && !voteLimiter)) {
    return request.method === 'GET'
      ? new Response(null, {status: 204, headers: {'Cache-Control': 'no-store'}})
      : json({error: 'unavailable'}, 503);
  }
  const token = request.headers.get('X-Poll-Token');
  const choice = request.headers.get('X-Poll-Choice');
  const ip = request.headers.get('CF-Connecting-IP');
  const turnstile = request.headers.get('X-Turnstile-Token');
  if (token !== null && !TOKEN.test(token)) return json({error: 'invalid_token'}, 400);
  if (request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin) return json({error: 'origin'}, 403);
    if (!token || (choice !== 'yes' && choice !== 'no')) return json({error: 'invalid_vote'}, 400);
    if (!turnstile || turnstile.length > 2048) return json({error: 'turnstile'}, 403);
  }

  try {
    if (!await isPublished(request, env.ASSETS, id)) return json({error: 'not_found'}, 404);
    // The key holds the poll id alone, so a query string or a header cannot force a fresh D1 read.
    const cache = (globalThis as {caches?: {default?: EdgeCache}}).caches?.default;
    const cacheKey = `${url.origin}/api/enquetes/${id}`;
    const totals = async () => {
      const row = await db.prepare(TOTALS).bind(id).first<{yes: number; no: number}>();
      const body = {choice: null, yes: row?.yes ?? 0, no: row?.no ?? 0};
      await cache?.put(cacheKey, Response.json(body, {headers: {'Cache-Control': `max-age=${TOTALS_TTL_SECONDS}`}}));
      return body;
    };
    if (!token) {
      // A visitor who has not voted still gets the vote buttons when the totals cannot be read.
      try {
        const cached = await cache?.match(cacheKey);
        if (cached) return json(await cached.json());
        // workers.dev has no edge cache, so a read that misses it counts against the visitor's limit.
        if (!ip || !(await limiter.limit({key: await rateKey(secret, ip)})).success) return json({choice: null});
        return json(await totals());
      } catch (error) {
        console.error(`poll totals failed: ${error instanceof Error ? error.message : error}`);
        return json({choice: null});
      }
    }
    if (!ip) return json({error: 'unavailable'}, 503);
    const key = await rateKey(secret, ip);
    if (!(await limiter.limit({key})).success ||
        (request.method === 'POST' && !(await voteLimiter!.limit({key})).success)) {
      return json({error: 'rate_limit'}, 429, {'Retry-After': '60'});
    }
    if (request.method === 'POST' && !await passesTurnstile(turnstileSecret, turnstile!, ip)) return json({error: 'turnstile'}, 403);
    const tokenHash = hex(await crypto.subtle.digest('SHA-256', encode(`${id}:${token}`)));
    const result = db.prepare(RESULT).bind(id, tokenHash);
    if (request.method === 'GET') return json(await result.first<Result>() ?? await totals());

    // Updating the same receipt moves the existing vote. Repeating the current choice is a no-op.
    const save = db.prepare(`INSERT INTO poll_receipts (vote_id, token_hash, choice)
      VALUES (?, ?, ?) ON CONFLICT (vote_id, token_hash) DO UPDATE SET choice = excluded.choice
      WHERE poll_receipts.choice <> excluded.choice`).bind(id, tokenHash, choice!);
    const [, read] = await db.batch<Result>([save, result]);
    // A closed poll ignores new receipts (migration 0003), so nothing comes back for this token.
    return json(read.results[0] ?? {error: 'closed'}, read.results.length ? 200 : 409);
  } catch (error) {
    console.error(`poll ${request.method} failed: ${error instanceof Error ? error.message : error}`);
    return json({error: 'unavailable'}, 503);
  }
}
