// Kwoty są w groszach, żeby uniknąć błędów zaokrągleń.

export function parsePrice(text) {
  const clean = String(text).replace(/\s|zł/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export function formatPrice(grosze) {
  return (grosze / 100).toLocaleString('pl-PL', {
    minimumFractionDigits: grosze % 100 ? 2 : 0,
    maximumFractionDigits: 2
  }) + ' zł';
}

// Dzieli koszty po równo. balance > 0: do zwrotu, balance < 0: do dopłaty.
// Suma sald zawsze równa się kosztom, których nikt jeszcze nie opłacił, ze znakiem minus.
export function splitCosts(items, guests) {
  const total = items.reduce((sum, item) => sum + (item.price || 0), 0);
  const base = guests.length ? Math.floor(total / guests.length) : 0;
  const extra = guests.length ? total % guests.length : 0;
  const people = guests.map((guest, index) => {
    const paid = items.reduce((sum, item) => sum + (item.paidBy === guest.id ? item.price || 0 : 0), 0);
    const share = base + (index < extra ? 1 : 0);
    return { id: guest.id, name: guest.name, paid, share, balance: paid - share };
  });
  const unpaid = total - people.reduce((sum, person) => sum + person.paid, 0);
  return { total, unpaid, people };
}

// Zamienia salda na listę przelewów: kto, komu, ile.
export function settle(people) {
  const debtors = people.filter((p) => p.balance < 0).map((p) => ({ ...p, left: -p.balance }));
  const creditors = people.filter((p) => p.balance > 0).map((p) => ({ ...p, left: p.balance }));
  const transfers = [];
  for (const debtor of debtors) {
    for (const creditor of creditors) {
      const amount = Math.min(debtor.left, creditor.left);
      if (!amount) continue;
      transfers.push({ from: debtor, to: creditor, amount });
      debtor.left -= amount;
      creditor.left -= amount;
    }
  }
  return transfers;
}

// Samolot i pociąg: cena biletu za osobę. Samochód i pojazd własny: koszt całego
// przejazdu dzielony na osoby, które się zadeklarowały, w górę do pełnego grosza.
export const isShared = (mode) => mode === 'car' || mode === 'own';

export function ridePrice({ mode, price }, riders) {
  return isShared(mode) ? Math.ceil((price || 0) / Math.max(1, riders)) : price || 0;
}

// Koszt paliwa w groszach. Przyjmuje tekst z pól, null oznacza brakującą lub błędną liczbę.
export function fuelCost({ usage, km, price }) {
  const [litres, distance, perLitre] = [usage, km, price].map((text) => {
    const clean = String(text).replace(/\s/g, '').replace(',', '.');
    return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : 0;
  });
  return litres && distance && perLitre ? Math.round(litres * distance * perLitre) : null; // l/100 km × km × zł = grosze
}

export function ofKind(kind, tabs, items) {
  const ids = tabs.filter((tab) => tab.kind === kind).map((tab) => tab.id);
  return items.filter((item) => ids.includes(item.tab));
}

export const isBought = (item) => !!(item.done || item.paidBy);

// Wspólny budżet: wpłaty i wpływy minus zakupy i inne koszty. Transport się nie liczy.
// refunds = ile budżet oddaje osobom, które zapłaciły z własnej kieszeni.
export function budgetOf(tabs, items, guests) {
  const sum = (list) => list.reduce((total, item) => total + (item.price || 0), 0);
  const shopping = ofKind('shop', tabs, items), entries = ofKind('budget', tabs, items);
  const bought = shopping.filter(isBought), costs = entries.filter((i) => i.flow === 'cost');
  const shops = sum(bought), other = sum(costs), paidIn = sum(entries) - other;
  const refunds = guests
    .map(({ id, name }) => ({ id, name, amount: sum([...bought, ...costs].filter((i) => i.paidBy === id)) }))
    .filter((refund) => refund.amount > 0);
  return { paidIn, shops, other, spent: shops + other, left: paidIn - shops - other, planned: sum(shopping) - shops, refunds };
}
