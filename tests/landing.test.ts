import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read = (name: string) => readFile(new URL(`../real/${name}`, import.meta.url), 'utf8');
const PORTAL_JS = await read('portal.js');

function boot(pending: boolean) {
  const state = {pending, mutate: () => {}, expire: () => {}, watching: false, listeners: new Map<string, () => void>(), runs: 0, cancelled: 0};
  const sandbox = {
    MutationObserver: class {
      constructor(callback: () => void) { state.mutate = () => { if (state.watching) callback(); }; }
      observe() { state.watching = true; }
      disconnect() { state.watching = false; }
    },
    setTimeout: (run: () => void) => { state.expire = run; return 1; },
    clearTimeout: () => { state.expire = () => {}; },
    addEventListener: (type: string, listener: () => void) => state.listeners.set(type, listener),
    removeEventListener: (type: string) => state.listeners.delete(type),
  } as Record<string, unknown>;
  runInNewContext(PORTAL_JS, sandbox);
  const {whenSettled} = sandbox.ClareiaLanding as {whenSettled: (root: unknown, run: () => void, cancelled?: () => void) => void};
  whenSettled({querySelector: () => state.pending ? {} : null}, () => { state.runs++; }, () => { state.cancelled++; });
  return state;
}

test('lands at once when nothing is loading', () => {
  const state = boot(false);
  assert.equal(state.runs, 1);
  assert.equal(state.listeners.size, 0);
});

test('waits for the loading lists, then lands once', () => {
  const state = boot(true);
  state.mutate();
  assert.equal(state.runs, 0);
  state.pending = false;
  state.mutate();
  state.mutate();
  state.expire();
  assert.equal(state.runs, 1);
  assert.equal(state.listeners.size, 0);
});

test('lands after the time limit when a list never answers', () => {
  const state = boot(true);
  state.expire();
  assert.equal(state.runs, 1);
});

test('does not move a visitor who scrolled or touched during the wait', () => {
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    const state = boot(true);
    state.listeners.get(type)!();
    state.pending = false;
    state.mutate();
    state.expire();
    assert.equal(state.runs, 0, type);
    assert.equal(state.cancelled, 1, type);
  }
});

test('every list that grows above or inside a section is marked while it loads', async () => {
  const app = await read('app.js');
  assert.match(PORTAL_JS, /id="bills-list" aria-live="polite"><p class="p-small" data-pending>/);
  assert.match(PORTAL_JS, /id="votes-list" aria-live="polite"><p class="p-small" data-pending>/);
  assert.match(PORTAL_JS, /id="votacao-chave"[^>]*hidden data-pending>/);
  assert.match(PORTAL_JS, /removeAttribute\('data-pending'\)/);
  assert.match(app, /<p class="records-note" role="status"\$\{attendanceState\.status === 'error' \? '' : ' data-pending'\}>/);
});
