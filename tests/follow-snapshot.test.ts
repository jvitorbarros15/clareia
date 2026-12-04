import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

type Snapshot = {
  months: number | number[];
  votes: number | null;
  bills: number | null;
  attendance: string | null;
};

const sandbox = {} as {
  ClareiaFollow: {
    diffSnapshot: (old: Snapshot | null | undefined, now: Snapshot | null | undefined) => string[];
  };
};
runInNewContext(await readFile(new URL('../real/portal.js', import.meta.url), 'utf8'), sandbox);
const {diffSnapshot} = sandbox.ClareiaFollow;

const base: Snapshot = {months: 6, votes: 10, bills: 3, attendance: 'v1'};

test('first visit or missing snapshot reports no changes', () => {
  assert.deepEqual(Array.from(diffSnapshot(null, base)), []);
  assert.deepEqual(Array.from(diffSnapshot(undefined, base)), []);
  assert.deepEqual(Array.from(diffSnapshot(base, null)), []);
});

test('no change between snapshots reports nothing', () => {
  assert.deepEqual(Array.from(diffSnapshot(base, {...base})), []);
  const withArrays: Snapshot = {months: [0, 1, 2], votes: null, bills: null, attendance: null};
  assert.deepEqual(Array.from(diffSnapshot(withArrays, {months: [0, 1, 2], votes: null, bills: null, attendance: null})), []);
});

test('detects each of the four changes individually and together', () => {
  assert.deepEqual(Array.from(diffSnapshot(base, {...base, months: 7})), ['months']);
  assert.deepEqual(Array.from(diffSnapshot({...base, months: [0, 1]}, {...base, months: [0, 1, 2]})), ['months']);
  assert.deepEqual(Array.from(diffSnapshot(base, {...base, votes: 11})), ['votes']);
  assert.deepEqual(Array.from(diffSnapshot({...base, votes: null}, {...base, votes: 2})), ['votes']);
  assert.deepEqual(Array.from(diffSnapshot({...base, votes: null}, {...base, votes: 0})), []);
  assert.deepEqual(Array.from(diffSnapshot(base, {...base, bills: 4})), ['bills']);
  assert.deepEqual(Array.from(diffSnapshot({...base, bills: null}, {...base, bills: 1})), ['bills']);
  assert.deepEqual(Array.from(diffSnapshot({...base, bills: null}, {...base, bills: 0})), []);
  assert.deepEqual(Array.from(diffSnapshot(base, {...base, attendance: 'v2'})), ['attendance']);
  assert.deepEqual(Array.from(diffSnapshot({...base, attendance: null}, {...base, attendance: 'v1'})), ['attendance']);
  assert.deepEqual(Array.from(diffSnapshot(base, {...base, attendance: null})), []);
  assert.deepEqual(
    Array.from(diffSnapshot(base, {months: 8, votes: 12, bills: 5, attendance: 'v2'})),
    ['months', 'votes', 'bills', 'attendance'],
  );
});
