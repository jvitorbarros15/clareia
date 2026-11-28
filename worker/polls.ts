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
  POLL_RATE_SECRET?: string;
};
type Result = {choice: 'yes' | 'no'; yes: number; no: number; revision: number};

const ID = /^[A-Za-z0-9._-]{1,128}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const RESULT = `SELECT r.choice, t.yes, t.no, t.revision
  FROM poll_receipts r JOIN poll_totals t USING (vote_id)
  WHERE r.vote_id = ? AND r.token_hash = ?`;
const encode = (value: string) => new TextEncoder().encode(value);
const hex = (value: ArrayBuffer) => Array.from(new Uint8Array(value), n => n.toString(16).padStart(2,'0')).join('');
const json = (body: object, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, {status, headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers}});

async function isPublished(request: Request, assets: PollEnv['ASSETS'], id: string): Promise<boolean> {
  const manifest = await assets.fetch(new Request(new URL('/manifest.json', request.url)));
  if (!manifest.ok) return false;
  const {base} = await manifest.json() as {base?: string};
  if (typeof base !== 'string' || !/^data\/[0-9a-f]{12}$/.test(base)) return false;
  const index = await assets.fetch(new Request(new URL(`/${base}/votacoes/index.json`, request.url)));
  if (!index.ok) return false;
  const {schema, votes} = await index.json() as {schema?: string; votes?: {id: string}[]};
  return schema === 'clareia.party-votes-index.v1' && Array.isArray(votes) && votes.some(vote => vote.id === id);
}

async function rateKey(secret: string, ip: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const hour = Math.floor(Date.now() / 3_600_000);
  return hex(await crypto.subtle.sign('HMAC', key, encode(`${hour}:${ip}`)));
}

export async function servePoll(request: Request, env: PollEnv): Promise<Response> {
  const url = new URL(request.url);
  const id = url.pathname.slice('/api/enquetes/'.length);
  if (!ID.test(id) || ['.', '..', 'index'].includes(id.toLowerCase())) return json({error: 'not_found'}, 404);
  if (request.method !== 'GET' && request.method !== 'POST') return json({error: 'method'}, 405, {Allow: 'GET, POST'});
  const {POLLS: db, POLL_RATE_LIMIT: limiter, POLL_RATE_SECRET: secret} = env;
  if (!db || !limiter || !secret) {
    return request.method === 'GET'
      ? new Response(null, {status: 204, headers: {'Cache-Control': 'no-store'}})
      : json({error: 'unavailable'}, 503);
  }
  const token = request.headers.get('X-Poll-Token');
  const choice = request.headers.get('X-Poll-Choice');
  const ip = request.headers.get('CF-Connecting-IP');
  if (token !== null && !TOKEN.test(token)) return json({error: 'invalid_token'}, 400);
  if (request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin) return json({error: 'origin'}, 403);
    if (!token || (choice !== 'yes' && choice !== 'no')) return json({error: 'invalid_vote'}, 400);
    if (!ip) return json({error: 'unavailable'}, 503);
  }

  try {
    if (!await isPublished(request, env.ASSETS, id)) return json({error: 'not_found'}, 404);
    if (!token) return json({choice: null});
    const tokenHash = hex(await crypto.subtle.digest('SHA-256', encode(`${id}:${token}`)));
    const result = db.prepare(RESULT).bind(id, tokenHash);
    if (request.method === 'GET') return json(await result.first<Result>() ?? {choice: null});

    if (!(await limiter.limit({key: await rateKey(secret, ip!)})).success) {
      return json({error: 'rate_limit'}, 429, {'Retry-After': '60'});
    }
    // Updating the same receipt moves the existing vote. Repeating the current choice is a no-op.
    const save = db.prepare(`INSERT INTO poll_receipts (vote_id, token_hash, choice)
      VALUES (?, ?, ?) ON CONFLICT (vote_id, token_hash) DO UPDATE SET choice = excluded.choice
      WHERE poll_receipts.choice <> excluded.choice`).bind(id, tokenHash, choice!);
    const [, read] = await db.batch<Result>([save, result]);
    return json(read.results[0] ?? {error: 'unavailable'}, read.results.length ? 200 : 503);
  } catch {
    return json({error: 'unavailable'}, 503);
  }
}
