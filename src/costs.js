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
