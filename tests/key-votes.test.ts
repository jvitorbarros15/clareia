import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

type Vote = {id: string; date?: string; description?: string; objects?: {title: string}[]};
type Autoplay = {hovered: boolean; focused: boolean; hidden: boolean; reducedMotion: boolean; count: number};
const sandbox = {} as {ClareiaKeyVotes: {
  pick: (votes: unknown, isSafeId: (id: unknown) => boolean) => Vote[];
  shouldAutoplay: (options: Autoplay) => boolean;
}};
runInNewContext(await readFile(new URL('../real/key-votes.js', import.meta.url), 'utf8'), sandbox);
const {pick, shouldAutoplay} = sandbox.ClareiaKeyVotes;
const isSafeId = (id: unknown) => typeof id === 'string' && /^[A-Za-z0-9._-]+$/.test(id) && id !== '.' && id !== '..' && id.toLowerCase() !== 'index';

test('picks PECs first and sorts by newest date and ascending id within each group', () => {
  const olderPec = {id: 'old-pec', date: '2025-01-01', description: 'pec 6/2025'};
  const laterObject = {id: 'new-pec', date: '2025-04-01', objects: [{title: 'PL 1/2025'}, {title: 'PEC7/2025'}]};
  const latest = {id: 'a', date: '2025-11-01', description: 'PECULIAR'};
  const tied = {id: 'b', date: latest.date};
  const older = {id: 'c', date: '2025-08-01'};
  const votes = Object.freeze([tied, older, olderPec, laterObject, latest]);
  assert.deepEqual(Array.from(pick(votes, isSafeId)), [laterObject, olderPec, latest]);
  assert.deepEqual(votes, [tied, older, olderPec, laterObject, latest]);
});

test('skips invalid entries and returns fewer than three when needed', () => {
  const safe = {id: 'vote_1-2.3'};
  const unsafe = ['../a', '.', '..', 'InDeX', '', 42].map(id => ({id, description: 'PEC 1'}));
  assert.deepEqual(Array.from(pick([null, undefined, 'vote', 1, [], {}, ...unsafe, safe], isSafeId)), [safe]);
  assert.deepEqual(Array.from(pick([], isSafeId)), []);
});

test('autoplay requires at least two slides and no pause flags', () => {
  const options = {hovered: false, focused: false, hidden: false, reducedMotion: false, count: 3};
  assert.equal(shouldAutoplay(options), true);
  assert.equal(shouldAutoplay({...options, count: 2}), true);
  for (const count of [0, 1]) assert.equal(shouldAutoplay({...options, count}), false);
  for (const flag of ['hovered', 'focused', 'hidden', 'reducedMotion']) {
    assert.equal(shouldAutoplay({...options, [flag]: true}), false, flag);
  }
});
