import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PARTIES} from '../src/parties.ts';

test('the browser party table matches the build party table', async () => {
  const app = await fs.readFile('real/app.js', 'utf8');
  const block = app.match(/const PARTIES = (\{[\s\S]*?\n {2}\});/)?.[1];
  assert.ok(block, 'PARTIES block in real/app.js');
  const browser = Function(`return (${block});`)() as Record<string, {slug: string; name: string}>;
  assert.deepEqual(browser, PARTIES);
});
