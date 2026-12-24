import { useState } from 'preact/hooks';
import { budgetOf, formatPrice, isBought, ofKind } from './costs.js';
import { people, run, say, Sheet, Form } from './lib.jsx';
import { Add, Edit, MODES, money, need, plain, Row, useEdit } from './tabs.jsx';

// Wpłaty są anonimowe, więc tylko ta przeglądarka pamięta, które są jej.
const MINE = 'partyfox.wplaty';
const readMine = () => { try { return JSON.parse(localStorage.getItem(MINE)) ?? []; } catch { return []; } };
const writeMine = (ids) => { try { localStorage.setItem(MINE, JSON.stringify(ids)); } catch { /* tryb prywatny */ } };

const amount = (text) => { const price = money(text); if (!price) throw new Error('Wpisz kwotę większą od zera.'); return price; };

export const Refunds = ({ refunds }) => <div><h3>Zwroty z budżetu</h3><ul class="sums">{refunds.map((r) => <li key={r.id}><span>{r.name}</span><b>{formatPrice(r.amount)}</b></li>)}</ul></div>;

export function Budget({ tab, items, all, tabs, guests, me, isAdmin, act, nameOf }) {
  const [editing, edit] = useEdit(items);
  const [adding, setAdding] = useState(false);
  const [mineIds, setMineIds] = useState(readMine);
  const budget = budgetOf(tabs, all, guests);
  const payments = items.filter((i) => i.flow === 'pay'), incomes = items.filter((i) => i.flow === 'income'), costs = items.filter((i) => i.flow === 'cost');
  const mine = payments.filter((i) => mineIds.includes(i.id));
  const total = (list) => list.reduce((sum, i) => sum + i.price, 0);
  const remember = (ids) => { writeMine(ids); setMineIds(ids); };
  const pay = ({ price }) => {
    const { id, saved } = act.addPayment(tab.id, amount(price));
    remember([...readMine(), id]);
    return saved;
  };
  const income = editing?.flow === 'income';
  return (
    <>
      <section class="panel stack">
        <div><p class="soft">{budget.left < 0 ? 'Brakuje' : 'Zostało'}</p><p class="big">{formatPrice(Math.abs(budget.left))}</p></div>
        <ul class="sums">
          <li><span>Wpłacono</span><b>{formatPrice(budget.paidIn)}</b></li>
          <li><span>Wydano</span><b>{formatPrice(budget.spent)}</b></li>
          {budget.planned > 0 && <li><span>Zaplanowane zakupy</span><b>{formatPrice(budget.planned)}</b></li>}
        </ul>
        <p class="soft">Transport nie wlicza się do budżetu.</p>
      </section>

      <section class="stack">
        <div class="head"><h3>Wpłaty</h3>{isAdmin && <button onClick={() => setAdding(true)}>Dopisz wpływ</button>}</div>
        <ul class="list">
          <li><span class="text"><span>Wpłaty uczestników</span><small>anonimowe, liczba wpłat: {payments.length}</small></span><span class="side">{formatPrice(total(payments))}</span></li>
          {incomes.map((item) => (
            <li key={item.id}>
              {isAdmin ? <Row item={item} sub="dopisane przez organizatora" onEdit={edit} /> : <span class="text"><span>{item.text}</span><small>dopisane przez organizatora</small></span>}
              <span class="side">{formatPrice(item.price)}</span>
            </li>))}
          {mine.map((item) => (
            <li key={item.id}>
              <span class="text"><span>Twoja wpłata: {formatPrice(item.price)}</span><small>widzisz to tylko na tym urządzeniu</small></span>
              <button class="side" onClick={() => { run(act.deleteItem(item.id)); remember(readMine().filter((id) => id !== item.id)); say('Wycofano wpłatę'); }}>Wycofaj</button>
            </li>))}
        </ul>
        <Add onAdd={pay}><input name="price" aria-label="Kwota Twojej wpłaty w złotych" placeholder="Ile wpłacasz? (zł)" inputMode="decimal" /></Add>
        <p class="soft">Twój nick nie zapisuje się przy wpłacie. Inni widzą tylko sumę i liczbę wpłat.</p>
      </section>

      <section class="stack">
        <h3>Wydatki</h3>
        <ul class="list">
          <li><span class="text"><span>Zakupy</span><small>kupione rzeczy z listy zakupów</small></span><span class="side">{formatPrice(budget.shops)}</span></li>
          {costs.map((item) => (
            <li key={item.id}>
              <Row item={item} onEdit={edit} sub={item.paidBy ? 'płaci ' + nameOf(item.paidBy) : 'prosto z budżetu'} />
              <span class="side">{formatPrice(item.price)}</span>
            </li>))}
        </ul>
        <Add onAdd={({ text, price }) => act.addItem(tab.id, { flow: 'cost', text: need(text), price: amount(price), paidBy: me })}>
          <input name="text" aria-label="Inny koszt" placeholder="Inny koszt" maxLength="300" /><input class="short" name="price" aria-label="Kwota kosztu w złotych" placeholder="zł" inputMode="decimal" />
        </Add>
      </section>
      {budget.refunds.length > 0 && <section class="panel"><Refunds refunds={budget.refunds} /></section>}

      {adding && <Sheet title="Dopisz wpływ" onClose={() => setAdding(false)}><Form submit="Dopisz" onSubmit={async (f) => { run(act.addItem(tab.id, { flow: 'income', text: need(f.text), price: amount(f.price) })); setAdding(false); }}>
        <label>Opis<input name="text" maxLength="300" placeholder="np. zebrane gotówką" /></label>
        <label>Kwota w złotych<input name="price" inputMode="decimal" /></label>
      </Form></Sheet>}
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={(f) => ({ text: need(f.text), price: amount(f.price), ...(income ? {} : { paidBy: f.paidBy || null }) })}>
        <label>Opis<input name="text" maxLength="300" defaultValue={editing.text} /></label>
        <label>Kwota w złotych<input name="price" inputMode="decimal" defaultValue={plain(editing.price)} /></label>
        {!income && <label>Kto płaci<select name="paidBy"><option value="">Prosto z budżetu</option>{guests.map((g) => <option key={g.id} value={g.id} selected={g.id === editing.paidBy}>{g.name}</option>)}</select></label>}
      </Edit>}
    </>
  );
}

export function Stats({ all, tabs, guests, party }) {
  const has = (kind) => tabs.some((t) => t.kind === kind);
  const of = (kind) => ofKind(kind, tabs, all);
  const budget = budgetOf(tabs, all, guests);
  const rides = of('travel'), ridersOf = (ride) => guests.filter((g) => ride.riders[g.id]).length;
  const going = guests.filter((g) => rides.some((ride) => ride.riders[g.id])).length;
  const days = party.startsAt ? Math.floor((party.startsAt.toMillis() - Date.now()) / 86400000) : null;
  const part = (list, test) => `${list.filter(test).length} z ${list.length}`;
  const groups = [
    ['Dojazd', [
      has('travel') && ['Wybrało transport', `${going} z ${guests.length}`],
      ...Object.entries(MODES).map(([mode, { name }]) => { const count = rides.filter((r) => r.mode === mode).reduce((sum, r) => sum + ridersOf(r), 0); return count > 0 && [name, people(count)]; })
    ]],
    ['Pieniądze', [
      has('budget') && ['Budżet', formatPrice(budget.paidIn)],
      ['Wydano', formatPrice(budget.spent)],
      has('budget') && [budget.left < 0 ? 'Brakuje' : 'Zostało', formatPrice(Math.abs(budget.left))],
      budget.planned > 0 && ['Zaplanowane zakupy', formatPrice(budget.planned)],
      guests.length > 0 && ['Wydatki na osobę', formatPrice(Math.ceil(budget.spent / guests.length))]
    ]],
    ['Przygotowania', [
      has('shop') && ['Kupione rzeczy', part(of('shop'), isBought)],
      has('food') && ['Potrawy z chętnym', part(of('food'), (i) => i.by)],
      has('tasks') && ['Zrobione zadania', part(of('tasks'), (i) => i.done)],
      has('fun') && ['Atrakcje', of('fun').length],
      has('poll') && ['Ankiety', of('poll').length]
    ]]
  ];
  return (
    <>
      <div class="two">
        <section class="panel"><p class="soft">Goście</p><p class="big">{guests.length}</p></section>
        <section class="panel"><p class="soft">Dni do imprezy</p><p class="big">{days === null ? '?' : Math.max(0, days)}</p></section>
      </div>
      {groups.map(([title, rows]) => { const shown = rows.filter(Boolean); return shown.length > 0 && <section class="panel stack" key={title}><h3>{title}</h3><ul class="sums">{shown.map(([name, value]) => <li key={name}><span>{name}</span><b>{value}</b></li>)}</ul></section>; })}
      <p class="soft">Liczy się samo z pozostałych zakładek. Transport nie wchodzi do wydatków.</p>
    </>
  );
}
