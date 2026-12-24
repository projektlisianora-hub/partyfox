import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice, parsePrice, splitCosts } from '../src/costs.js';

const guests = ['lis', 'ola', 'kuba'].map((id) => ({ id, name: id }));

test('ceny po polsku', () => {
  assert.equal(parsePrice('12,50 zł'), 1250);
  assert.equal(parsePrice('1 200'), 120000);
  assert.equal(parsePrice('dużo'), null);
  assert.equal(parsePrice('-5'), null);
  assert.equal(formatPrice(1250), '12,50 zł');
  assert.equal(formatPrice(4000), '40 zł');
});

test('reszta z dzielenia nie ginie', () => {
  const { total, unpaid, people } = splitCosts([{ price: 10000, paidBy: 'lis' }], guests);
  assert.equal(total, 10000);
  assert.equal(unpaid, 0);
  assert.deepEqual(people.map((p) => p.share), [3334, 3333, 3333]);
  assert.equal(people.reduce((sum, p) => sum + p.balance, 0), 0);
});

test('nieopłacone zakupy i pusta lista gości', () => {
  assert.equal(splitCosts([{ price: 500, paidBy: null }, { text: 'bez ceny' }], guests).unpaid, 500);
  assert.deepEqual(splitCosts([{ price: 500 }], []).people, []);
});
