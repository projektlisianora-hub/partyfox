import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetOf, formatPrice, fuelCost, parsePrice, ridePrice, settle, splitCosts } from '../src/costs.js';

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

test('rozliczenie zeruje salda', () => {
  const { people } = splitCosts([{ price: 9000, paidBy: 'lis' }, { price: 3000, paidBy: 'ola' }], guests);
  assert.deepEqual(settle(people).map((t) => [t.from.id, t.to.id, t.amount]), [['ola', 'lis', 1000], ['kuba', 'lis', 4000]]);
});

test('koszt przejazdu', () => {
  assert.equal(ridePrice({ mode: 'own', price: 12000 }, 1), 12000);
  assert.equal(ridePrice({ mode: 'own', price: 12000 }, 4), 3000);
  assert.equal(ridePrice({ mode: 'car', price: 10000 }, 3), 3334);
  assert.equal(ridePrice({ mode: 'train', price: 6000 }, 3), 6000);
});

test('koszt paliwa', () => {
  assert.equal(fuelCost({ usage: '6,5', km: '240', price: '6,29' }), 9812); // 15,6 l × 6,29 zł
  assert.equal(fuelCost({ usage: '7', km: '1 000', price: '6' }), 42000);
  assert.equal(fuelCost({ usage: '', km: '240', price: '6' }), null);
  assert.equal(fuelCost({ usage: 'dużo', km: '240', price: '6' }), null);
});

test('budżet: zakupy i inne koszty, bez transportu', () => {
  const tabs = [{ id: 's', kind: 'shop' }, { id: 'b', kind: 'budget' }, { id: 't', kind: 'travel' }];
  const items = [
    { tab: 'b', flow: 'pay', price: 10000 }, { tab: 'b', flow: 'pay', price: 5000 }, { tab: 'b', flow: 'income', price: 2000 },
    { tab: 'b', flow: 'cost', price: 3000, paidBy: 'ola' }, { tab: 'b', flow: 'cost', price: 500, paidBy: null },
    { tab: 's', price: 4000, paidBy: 'ola', done: true }, { tab: 's', price: 1000, paidBy: null, done: false },
    { tab: 't', mode: 'own', price: 90000, riders: {} }
  ];
  assert.deepEqual(budgetOf(tabs, items, guests), {
    paidIn: 17000, shops: 4000, other: 3500, spent: 7500, left: 9500, planned: 1000, refunds: [{ id: 'ola', name: 'ola', amount: 7000 }]
  });
});
