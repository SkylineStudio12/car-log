import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typeForCategory, COST_CATEGORIES } from '../src/domain/enums.js';

test('cost category decides the stored type', () => {
  assert.equal(typeForCategory('oil-service'), 'service');
  assert.equal(typeForCategory('insurance'), 'expense');
  assert.equal(typeForCategory('other'), 'expense');
  assert.equal(typeForCategory('other', 'service'), 'service');
  assert.equal(COST_CATEGORIES.filter((c) => c === 'other').length, 1);
});
