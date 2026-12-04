import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

type Snapshot = {
  year?: number;
  months: number | number[];
  votes: number | null;
  bills: number | null;
  attendance: string | null;
};

const sandbox = {} as {
  ClareiaFollow: {
    diffSnapshot: (old: Snapshot | null | undefined, now: Snapshot | null | undefined) => string[];
    newSince: (old: Snapshot | null | undefined, now: Snapshot | null | undefined) => {months: number[]; votes: number; bills: number; attendance: boolean};
  };
};
runInNewContext(await readFile(new URL('../real/portal.js', import.meta.url), 'utf8'), sandbox);
const {diffSnapshot, newSince} = sandbox.ClareiaFollow;
const plain = (value: ReturnType<typeof newSince>) => ({...value, months: Array.from(value.months)});
const empty = {months: [], votes: 0, bills: 0, attendance: false};
const yearly: Snapshot = {year: 2026, months: [1, 2, 3], votes: 10, bills: 3, attendance: 'v1'};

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

test('a different year reports no changes', () => {
  assert.deepEqual(Array.from(diffSnapshot(yearly, {...yearly, year: 2027, months: [1, 2, 3, 4], votes: 99})), []);
});

test('newSince is empty without an old snapshot or with another year', () => {
  assert.deepEqual(plain(newSince(null, yearly)), empty);
  assert.deepEqual(plain(newSince(undefined, yearly)), empty);
  assert.deepEqual(plain(newSince(yearly, {...yearly, year: 2027, months: [1, 2, 3, 4], votes: 99})), empty);
  assert.deepEqual(plain(newSince(yearly, {...yearly})), empty);
});

test('newSince reports new months, votes, bills and attendance', () => {
  assert.deepEqual(plain(newSince(yearly, {...yearly, months: [1, 2, 3, 4, 5]})), {...empty, months: [4, 5]});
  assert.deepEqual(plain(newSince(yearly, {...yearly, votes: 14})), {...empty, votes: 4});
  assert.deepEqual(plain(newSince({...yearly, votes: null}, {...yearly, votes: 7})), {...empty, votes: 7});
  assert.deepEqual(plain(newSince(yearly, {...yearly, votes: 8})), empty);
  assert.deepEqual(plain(newSince(yearly, {...yearly, bills: 5})), {...empty, bills: 2});
  assert.deepEqual(plain(newSince({...yearly, bills: null}, {...yearly, bills: 2})), {...empty, bills: 2});
  assert.deepEqual(plain(newSince(yearly, {...yearly, attendance: 'v2'})), {...empty, attendance: true});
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
