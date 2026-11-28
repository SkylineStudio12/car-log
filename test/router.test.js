import { test } from 'node:test';
import assert from 'node:assert/strict';
import { match } from '../src/router.js';

test('match extracts params', () => {
  assert.deepEqual(match('/entry/:id', '/entry/abc'), { id: 'abc' });
  assert.deepEqual(match('/entry/new/:type', '/entry/new/refuel'), { type: 'refuel' });
  assert.equal(match('/entry/:id', '/vehicle/abc'), null);
  assert.equal(match('/entry/:id', '/entry'), null);
});
