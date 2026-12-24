import { useState } from 'preact/hooks';
import { formatPrice, fuelCost, isShared, parsePrice, ridePrice, settle, splitCosts } from './costs.js';
import { dayKey, Form, run, say, Sheet } from './lib.jsx';
import { MAX_GUESTS } from './party.js';
import { Files } from './files.jsx';
import { Budget, Stats } from './budget.jsx';

export const KINDS = { shop: 'Lista zakupów', food: 'Potrawy i przekąski', tasks: 'Zadania do wykonania', travel: 'Transport', guests: 'Lista gości', poll: 'Ankiety', music: 'Playlista', fun: 'Atrakcje', cal: 'Kalendarz', budget: 'Budżet', stats: 'Statystyki', files: 'Zdjęcia i pliki' };

export const need = (text) => { const clean = text.trim(); if (!clean) throw new Error('Wpisz nazwę.'); return clean; };
export const money = (text) => { if (!text.trim()) return 0; const price = parsePrice(text); if (price === null) throw new Error('Wpisz kwotę, na przykład 25 albo 12,50.'); return price; };
export const plain = (price) => price ? String(price / 100).replace('.', ',') : '';
const link = (text) => { const url = text.trim(); if (url && !/^https:\/\/\S+$/.test(url)) throw new Error('Link musi zaczynać się od https://'); return url; };
const Empty = ({ children }) => <p class="soft">{children}</p>;

// Dopisywanie w jednym wierszu. Pole czyści się od razu, żeby wpisywać dalej.
export function Add({ onAdd, children, class: cls = '' }) {
  const submit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const done = onAdd(Object.fromEntries(new FormData(form)));
      if (done) run(done);
      form.reset();
      form.elements[0].focus();
    } catch (error) { say(error.message); }
  };
  return <form class={'add ' + cls} onSubmit={submit}>{children}<button class="go">Dodaj</button></form>;
}

// Edycja wpisu. Usunięcie można cofnąć.
export function Edit({ item, title = 'Edytuj', act, read, onClose, children }) {
  const save = async (fields) => { const changes = read(fields); run(act.updateItem(item.id, changes)); onClose(); };
  const remove = () => {
    run(act.deleteItem(item.id));
    say('Usunięto', { label: 'Cofnij', run: () => run(act.restoreItem(item)) });
    onClose();
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <Form onSubmit={save} submit="Zapisz">{children}</Form>
      <button class="danger" onClick={remove}>Usuń</button>
    </Sheet>
  );
}

export const useEdit = (items) => { const [id, setId] = useState(null); return [items.find((i) => i.id === id), setId]; };
export const Row = ({ item, sub, done, onEdit }) => <button class="text" onClick={() => onEdit(item.id)}><span class={done ? 'done' : ''}>{item.text}</span>{sub && <small>{sub}</small>}</button>;

function Shop({ tab, items, tabs, guests, me, act, nameOf }) {
  const [editing, edit] = useEdit(items);
  const { total, unpaid, people } = splitCosts(items, guests);
  const transfers = settle(people);
  // Gdy jest zakładka z budżetem, zakupy opłaca wspólna pula, więc nie ma płacących ani rozliczeń.
  const pooled = tabs.some((t) => t.kind === 'budget');
  return (
    <>
      <section class="panel stack">
        <div class="two"><div><p class="soft">Razem</p><p class="big">{formatPrice(total)}</p></div><div><p class="soft">Na osobę</p><p class="big">{formatPrice(guests.length ? Math.ceil(total / guests.length) : 0)}</p></div></div>
        {pooled && <p class="soft">Zakupy opłaca wspólny budżet.</p>}
        {!pooled && unpaid > 0 && <p class="soft">Za {formatPrice(unpaid)} nikt jeszcze nie zapłacił. Rozliczenie pojawi się, gdy wszystko będzie opłacone.</p>}
        {!pooled && unpaid === 0 && transfers.length > 0 && <div><h3>Kto komu oddaje</h3><ul class="sums">{transfers.map((t) => <li key={t.from.id + t.to.id}><span>{t.from.name} → {t.to.name}</span><b>{formatPrice(t.amount)}</b></li>)}</ul></div>}
      </section>
      {items.length === 0 && <Empty>Lista jest pusta. Dopisz pierwszą rzecz.</Empty>}
      <ul class="list">{items.map((item) => (
        <li key={item.id}>
          <button class="check" aria-pressed={!!item.done} aria-label={'Kupione: ' + item.text} onClick={() => run(act.updateItem(item.id, { done: !item.done, ...(!pooled && !item.done && !item.paidBy ? { paidBy: me } : {}) }))}><i>{item.done ? '✓' : ''}</i></button>
          <Row item={item} done={item.done} onEdit={edit} sub={!pooled && item.paidBy ? 'płaci ' + nameOf(item.paidBy) : item.done ? 'kupione' : 'do kupienia'} />
          <span class="side">{item.price ? formatPrice(item.price) : ''}</span>
        </li>))}
      </ul>
      <Add onAdd={({ text, price }) => act.addItem(tab.id, { text: need(text), price: money(price), paidBy: null, done: false })}>
        <input name="text" aria-label="Co kupić" placeholder="Co kupić?" maxLength="300" /><input class="short" name="price" aria-label="Cena w złotych" placeholder="zł" inputMode="decimal" />
      </Add>
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={(f) => ({ text: need(f.text), price: money(f.price), ...(pooled ? {} : { paidBy: f.paidBy || null }) })}>
        <label>Co kupić<input name="text" maxLength="300" defaultValue={editing.text} /></label>
        <label>Cena w złotych<input name="price" inputMode="decimal" defaultValue={plain(editing.price)} /></label>
        {!pooled && <label>Kto płaci<select name="paidBy"><option value="">Jeszcze nikt</option>{guests.map((g) => <option key={g.id} value={g.id} selected={g.id === editing.paidBy}>{g.name}</option>)}</select></label>}
      </Edit>}
    </>
  );
}

function Tasks({ tab, items, me, act, nameOf }) {
  const [editing, edit] = useEdit(items);
  const take = async (item) => { if (!await act.claim(item.id, me)) say('Ktoś był szybszy.'); };
  const left = items.filter((item) => !item.done);
  const free = left.filter((item) => !item.by).length;
  return (
    <>
      {items.length === 0
        ? <Empty>Nie ma jeszcze zadań. Dopisz pierwsze.</Empty>
        : <p class="soft">{left.length ? `Do zrobienia: ${left.length}, bez chętnych: ${free}` : 'Wszystko zrobione.'}</p>}
      <ul class="list">{[...left, ...items.filter((item) => item.done)].map((item) => (
        <li key={item.id}>
          <button class="check" aria-pressed={!!item.done} aria-label={'Zrobione: ' + item.text} onClick={() => run(act.updateItem(item.id, { done: !item.done, ...(!item.done && !item.by ? { by: me } : {}) }))}><i>{item.done ? '✓' : ''}</i></button>
          <Row item={item} done={item.done} onEdit={edit} sub={!item.by ? 'jeszcze wolne' : item.by === me ? (item.done ? 'zrobione przez Ciebie' : 'Ty to robisz') : (item.done ? 'zrobione, ' : 'robi ') + nameOf(item.by)} />
          {!item.done && !item.by && <button class="side take" onClick={() => run(take(item))}>Ja to zrobię</button>}
          {!item.done && item.by === me && <button class="side" onClick={() => run(act.release(item.id))}>Oddaj</button>}
        </li>))}
      </ul>
      <Add onAdd={({ text }) => act.addItem(tab.id, { text: need(text), by: null, done: false })}><input name="text" aria-label="Nowe zadanie" placeholder="Co trzeba zrobić?" maxLength="300" /></Add>
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={(f) => ({ text: need(f.text) })}><label>Zadanie<input name="text" maxLength="300" defaultValue={editing.text} /></label></Edit>}
    </>
  );
}

function Food({ tab, items, me, act, nameOf }) {
  const [editing, edit] = useEdit(items);
  const take = async (item) => { if (!await act.claim(item.id, me)) say('Ktoś był szybszy.'); };
  return (
    <>
      {items.length === 0 && <Empty>Co będzie na stole? Dopisz pierwszą potrawę.</Empty>}
      <ul class="list">{items.map((item) => (
        <li key={item.id}>
          <Row item={item} onEdit={edit} sub={!item.by ? 'jeszcze wolne' : item.by === me ? 'Ty to bierzesz' : 'bierze ' + nameOf(item.by)} />
          {!item.by && <button class="side take" onClick={() => run(take(item))}>Ja to biorę</button>}
          {item.by === me && <button class="side" onClick={() => run(act.release(item.id))}>Oddaj</button>}
        </li>))}
      </ul>
      <Add onAdd={({ text }) => act.addItem(tab.id, { text: need(text), by: null })}><input name="text" aria-label="Nowa potrawa" placeholder="Potrawa lub przekąska" maxLength="300" /></Add>
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={(f) => ({ text: need(f.text) })}><label>Potrawa<input name="text" maxLength="300" defaultValue={editing.text} /></label></Edit>}
    </>
  );
}

export const MODES = {
  plane: { name: 'Samolot', hint: 'np. lot 9:40 z Gdańska', price: 'Cena biletu za osobę' },
  train: { name: 'Pociąg', hint: 'np. 8:15 z Warszawy', price: 'Cena biletu za osobę' },
  car: { name: 'Samochód', hint: 'np. taksówka z dworca', price: 'Koszt całego przejazdu' },
  own: { name: 'Pojazd własny', hint: 'np. granatowe kombi, wyjazd z Łodzi o 15:00', price: 'Koszt całego przejazdu' }
};
const ICONS = {
  plane: 'M12 2.5c.9 0 1.4 1 1.4 2.3V9l7.6 4.8v1.9l-7.6-2.3v4.3l2.2 1.7v1.5L12 19.9l-3.6 1v-1.5l2.2-1.7v-4.3L3 15.7v-1.9L10.6 9V4.8c0-1.3.5-2.3 1.4-2.3Z',
  train: 'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3l2 3h-2.3l-2-3H9.3l-2 3H5l2-3a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-.8 3v5h11.6V6ZM8 13.3a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Zm8 0a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z',
  car: 'M6.5 5h11l2.5 6 1 1.5V19h-3v-2H6v2H3v-6.5L4 11ZM8 7l-1.6 4h11.2L16 7Zm-1.5 5.8a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm11 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z',
  own: 'M8 7a5 5 0 1 0 4.7 6.6H15V16h3v-2.4h3V10.4h-8.3A5 5 0 0 0 8 7Zm0 3.3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4Z'
};
const Icon = ({ mode }) => <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" fill-rule="evenodd" aria-hidden="true" style="color: var(--accent); flex: none"><path d={ICONS[mode]} /></svg>;

const FUEL = 'partyfox.paliwo'; // ostatnie wartości kierowcy, tylko w tej przeglądarce
const lastFuel = () => { try { return { usage: '', km: '', price: '', ...JSON.parse(localStorage.getItem(FUEL)) }; } catch { return { usage: '', km: '', price: '' }; } };

function FuelCalculator({ onCost }) {
  const [fuel, setFuel] = useState(lastFuel);
  const cost = fuelCost(fuel);
  const change = (field) => (e) => {
    const next = { ...fuel, [field]: e.currentTarget.value };
    setFuel(next);
    try { localStorage.setItem(FUEL, JSON.stringify(next)); } catch { /* tryb prywatny */ }
    const total = fuelCost(next);
    if (total !== null) onCost(total);
  };
  const field = (name, label, hint) => <label>{label}<input inputMode="decimal" autocomplete="off" placeholder={hint} value={fuel[name]} onInput={change(name)} /></label>;
  return (
    <fieldset class="fuel">
      <legend>Kalkulator paliwa</legend>
      {field('usage', 'Zużycie paliwa (l na 100 km)', 'np. 6,5')}
      <div class="two">{field('km', 'Liczba km', 'np. 240')}{field('price', 'Cena za litr (zł)', 'np. 6,29')}</div>
      <p class="soft" role="status">{cost === null ? 'Podaj trzy liczby, a koszt policzy się sam. Jeśli wracacie razem, wpisz kilometry w obie strony.' : <>Paliwo: <b>{formatPrice(cost)}</b></>}</p>
    </fieldset>
  );
}

function RideFields({ mode, item }) {
  const [price, setPrice] = useState(() => plain(item ? item.price : mode === 'own' ? fuelCost(lastFuel()) : null));
  return (
    <>
      <label>Opis<input name="text" required maxLength="300" placeholder={MODES[mode].hint} defaultValue={item?.text} /></label>
      {mode === 'own' && <FuelCalculator onCost={(cost) => setPrice(plain(cost))} />}
      <label>{MODES[mode].price} (zł)<input name="price" inputMode="decimal" value={price} onInput={(e) => setPrice(e.currentTarget.value)} /><small>{mode === 'own' && 'Kalkulator wpisuje tu kwotę. Możesz ją zmienić, na przykład doliczyć autostradę. '}{isShared(mode) ? 'Dzieli się po równo na wszystkich, którzy jadą' + (mode === 'own' ? ', razem z kierowcą.' : '.') : 'Każda osoba płaci za swój bilet.'}</small></label>
      {mode === 'own' && <label>Wolne miejsca, bez kierowcy<input name="free" type="number" min="1" max="50" required defaultValue={item ? item.seats - 1 : 3} /></label>}
      {mode === 'car' && <label>Miejsca dla pasażerów<input name="free" type="number" min="1" max="50" required defaultValue={item?.seats ?? 4} /></label>}
    </>
  );
}

function readRide(mode, f, riders = 0) {
  const seats = isShared(mode) ? Number(f.free) + (mode === 'own' ? 1 : 0) : null;
  if (seats !== null && seats < riders) throw new Error('Zadeklarowało się już więcej osób, niż jest miejsc.');
  return { text: need(f.text), price: money(f.price), seats };
}

function Travel({ tab, items, guests, me, isAdmin, act, nameOf }) {
  const [editing, edit] = useEdit(items);
  const [adding, setAdding] = useState(null);
  const known = guests.map((g) => g.id);
  const ridersOf = (item) => Object.keys(item.riders).filter((id) => known.includes(id));
  const mine = items.filter((i) => i.riders[me]);
  const undecided = guests.filter((g) => !items.some((i) => i.riders[g.id]));
  const join = async (item) => { if (!await act.joinRide(item.id, me, mine.map((i) => i.id), known)) say('Nie ma już wolnych miejsc.'); };
  const add = async (fields) => {
    const own = adding === 'own';
    const ride = readRide(adding, fields);
    // Kierowca jedzie swoim pojazdem, więc zwalnia miejsce gdzie indziej.
    if (own) mine.forEach((i) => run(act.leaveRide(i.id, me)));
    run(act.addItem(tab.id, { ...ride, mode: adding, by: own ? me : null, riders: own ? { [me]: true } : {} }));
    setAdding(null);
  };
  return (
    <>
      <section class="panel"><p class="soft">Twój wybór</p>{mine.length
        ? mine.map((i) => <p key={i.id} class="big" style="font-size: 25px">{MODES[i.mode].name}, {formatPrice(ridePrice(i, ridersOf(i).length))}</p>)
        : <p class="big" style="font-size: 25px">Jeszcze nie wybrano</p>}</section>
      {Object.entries(MODES).map(([mode, { name }]) => (
        <section key={mode} class="stack" style="gap: 4px">
          <div class="head"><span style="display: flex; align-items: center; gap: 10px"><Icon mode={mode} /><h3>{name}</h3></span><button onClick={() => setAdding(mode)}>{mode === 'own' ? 'Zgłoś swój' : 'Dodaj'}</button></div>
          <ul class="list">{items.filter((i) => i.mode === mode).map((item) => {
            const riders = ridersOf(item), here = !!item.riders[me], free = item.seats === null ? null : item.seats - riders.length;
            const driver = mode === 'own' && item.by === me;
            const cost = !item.price ? 'koszt do ustalenia' : isShared(mode) ? `${formatPrice(ridePrice(item, riders.length))} na osobę z ${formatPrice(item.price)}` : `${formatPrice(item.price)} za osobę`;
            const who = riders.map((id) => nameOf(id) + (mode === 'own' && id === item.by ? ' (kierowca)' : '')).join(', ');
            const sub = <>{cost}{free !== null && <><br />{free > 0 ? `wolne miejsca: ${free}` : 'brak wolnych miejsc'}</>}<br />{who || 'nikt się jeszcze nie zadeklarował'}</>;
            const mayEdit = mode !== 'own' || driver || isAdmin;
            return (
              <li key={item.id}>
                {mayEdit ? <Row item={item} sub={sub} onEdit={edit} /> : <span class="text"><span>{item.text}</span><small>{sub}</small></span>}
                {!here && free !== 0 && <button class="side take" onClick={() => run(join(item))}>Jadę tym</button>}
                {here && !driver && <button class="side" onClick={() => run(act.leaveRide(item.id, me))}>Rezygnuję</button>}
              </li>);
          })}</ul>
        </section>))}
      {items.length > 0 && undecided.length > 0 && <p class="soft">Bez deklaracji: {undecided.map((g) => g.name).join(', ')}.</p>}
      {adding && <Sheet title={adding === 'own' ? 'Jadę swoim pojazdem' : MODES[adding].name} onClose={() => setAdding(null)}><Form onSubmit={add} submit={adding === 'own' ? 'Zgłoś pojazd' : 'Dodaj'}><RideFields mode={adding} /></Form></Sheet>}
      {editing && <Edit item={editing} title={MODES[editing.mode].name} act={act} onClose={() => edit(null)} read={(f) => readRide(editing.mode, f, ridersOf(editing).length)}><RideFields mode={editing.mode} item={editing} /></Edit>}
    </>
  );
}

function Guests({ guests, me, isAdmin, act }) {
  const [removing, setRemoving] = useState(null);
  return (
    <>
      <p class="soft">{guests.length} z {MAX_GUESTS} miejsc zajętych</p>
      <ul class="list">{guests.map((g) => (
        <li key={g.id}><span class="mark" aria-hidden="true">{[...g.name][0].toUpperCase()}</span><span class="text" style="display: flex; align-items: center">{g.name}{g.id === me && <span class="soft">&nbsp;(to Ty)</span>}</span>
          {isAdmin && g.id !== me && <button class="side plain" aria-label={'Usuń: ' + g.name} onClick={() => setRemoving(g)}>Usuń</button>}
        </li>))}
      </ul>
      {guests.length < MAX_GUESTS && <Add onAdd={({ text }) => act.addGuest(text)}><input name="text" aria-label="Nick gościa" placeholder="Nick gościa" maxLength="40" /></Add>}
      <p class="soft">Kto wejdzie z linku i poda hasło, dopisze się do listy automatycznie.</p>
      {removing && <Sheet title={`Usunąć z listy: ${removing.name}?`} onClose={() => setRemoving(null)}><p>Ta osoba straci dostęp do imprezy. Może wrócić, jeśli zna hasło.</p><button class="danger" onClick={() => { run(act.removeGuest(removing.id)); setRemoving(null); }}>Usuń z listy</button></Sheet>}
    </>
  );
}

function Poll({ poll, guests, me, act, onEdit }) {
  const [picked, setPicked] = useState(null);
  const votes = Object.entries(poll.votes).filter(([id]) => guests.some((g) => g.id === id));
  const voted = me in poll.votes;
  const chosen = voted ? poll.votes[me] : picked;
  const send = async () => { if (!await act.vote(poll.id, me, picked)) say('Twój głos jest już oddany.'); };
  return (
    <section class="panel stack" style="gap: 10px">
      <div class="head"><h3>{poll.text}</h3><button class="plain" onClick={() => onEdit(poll.id)}>Edytuj</button></div>
      {poll.options.map((option, i) => {
        const count = votes.filter(([, v]) => v === i).length;
        return <button class="vote" key={i} disabled={voted} aria-pressed={chosen === i} onClick={() => setPicked(i)}><i style={{ width: (votes.length ? count / votes.length * 100 : 0) + '%' }} /><span>{option}</span><span>{count}</span></button>;
      })}
      {!voted && picked !== null && <button class="go" onClick={() => run(send())}>Oddaj głos</button>}
      <p class="soft">{voted ? 'Twój głos jest oddany.' : picked === null ? 'Wybierz odpowiedź.' : 'Oddanego głosu nie da się zmienić.'} Zagłosowało {votes.length} z {guests.length}.</p>
    </section>
  );
}

function Polls({ tab, items, guests, me, act }) {
  const [adding, setAdding] = useState(false);
  const [editing, edit] = useEdit(items);
  const create = async ({ text, options }) => {
    const list = [...new Set(options.split('\n').map((o) => o.trim()).filter(Boolean))];
    if (list.length < 2) throw new Error('Podaj co najmniej dwie odpowiedzi, każdą w nowej linii.');
    if (list.length > 10) throw new Error('Ankieta może mieć najwyżej 10 odpowiedzi.');
    run(act.addItem(tab.id, { text: need(text), options: list, votes: {} }));
    setAdding(false);
  };
  return (
    <>
      {items.length === 0 && <Empty>Sąd jeszcze nie obraduje. Dodaj pierwszą ankietę.</Empty>}
      {items.map((poll) => <Poll key={poll.id} poll={poll} guests={guests} me={me} act={act} onEdit={edit} />)}
      <button class="go" onClick={() => setAdding(true)}>Nowa ankieta</button>
      {adding && <Sheet title="Nowa ankieta" onClose={() => setAdding(false)}><Form onSubmit={create} submit="Dodaj ankietę">
        <label>Pytanie<input name="text" required maxLength="300" /></label>
        <label>Odpowiedzi<textarea name="options" rows="4" required /><small>Każda w nowej linii.</small></label>
      </Form></Sheet>}
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={(f) => ({ text: need(f.text) })}><label>Pytanie<input name="text" maxLength="300" defaultValue={editing.text} /></label></Edit>}
    </>
  );
}

const site = (url) => /spotify\./.test(url) ? 'Spotify' : /youtu\.?be/.test(url) ? 'YouTube' : 'Otwórz';

function Music({ tab, items, me, act, nameOf }) {
  const [adding, setAdding] = useState(false);
  const [editing, edit] = useEdit(items);
  const read = (f) => ({ text: need(f.text), url: link(f.url) });
  const fields = (item) => <><label>Utwór lub notatka<input name="text" required maxLength="300" defaultValue={item?.text} /></label><label>Link z YouTube lub Spotify (opcjonalnie)<input name="url" type="url" maxLength="500" placeholder="https://" defaultValue={item?.url} /></label></>;
  return (
    <>
      {items.length === 0 && <Empty>Cisza w norze. Dodaj pierwszy utwór.</Empty>}
      <ul class="list">{items.map((item) => <li key={item.id}><Row item={item} onEdit={edit} sub={item.by && 'dodaje ' + nameOf(item.by)} />{item.url && <a class="side" href={item.url} target="_blank" rel="noopener noreferrer">{site(item.url)}</a>}</li>)}</ul>
      <button class="go" onClick={() => setAdding(true)}>Dodaj do playlisty</button>
      {adding && <Sheet title="Dodaj do playlisty" onClose={() => setAdding(false)}><Form submit="Dodaj" onSubmit={async (f) => { run(act.addItem(tab.id, { ...read(f), by: me })); setAdding(false); }}>{fields()}</Form></Sheet>}
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={read}>{fields(editing)}</Edit>}
    </>
  );
}

function Fun({ tab, items, act, party }) {
  const [editing, edit] = useEdit(items);
  const [day, setDay] = useState(null), [time, setTime] = useState('');
  const event = party.startsAt?.toDate();
  // Podpowiedź daty: dzień imprezy, a dla godzin do 6:00 następny, bo zabawa trwa po północy.
  // Tak samo liczą się starsze wpisy, które mają tylko godzinę.
  const guess = (hour) => {
    if (!event) return '';
    const afterMidnight = hour && hour < '06:00' && event.getHours() >= 6;
    return dayKey(new Date(event.getFullYear(), event.getMonth(), event.getDate() + (afterMidnight ? 1 : 0)));
  };
  const dayOf = (item) => item.day ?? (item.time ? guess(item.time) : '');
  const rank = (item) => (dayOf(item) || '9999') + ' ' + (item.time || '99');
  const add = ({ text, day: date, time: hour }) => {
    const saved = act.addItem(tab.id, { text: need(text), time: hour, ...(date && { day: date }) });
    setDay(null); setTime('');
    return saved;
  };
  return (
    <>
      {items.length === 0 && <Empty>Co się będzie działo? Dodaj pierwszą atrakcję.</Empty>}
      <ul class="list">{[...items].sort((a, b) => rank(a).localeCompare(rank(b))).map((item) => <li key={item.id}><span class="time">{dayOf(item) && <small>{dayOf(item).split('-').reverse().join('.')}</small>}{item.time || '–'}</span><Row item={item} onEdit={edit} /></li>)}</ul>
      <Add class="dated" onAdd={add}>
        <input name="text" aria-label="Atrakcja" placeholder="Atrakcja" maxLength="300" />
        <input name="day" type="date" aria-label="Data" value={day ?? guess(time)} onInput={(e) => setDay(e.currentTarget.value)} />
        <input name="time" type="time" aria-label="Godzina, opcjonalnie" value={time} onInput={(e) => setTime(e.currentTarget.value)} />
      </Add>
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={(f) => { const date = f.day || editing.day; return { text: need(f.text), time: f.time, ...(date && { day: date }) }; }}>
        <label>Atrakcja<input name="text" maxLength="300" defaultValue={editing.text} /></label>
        <div class="two"><label>Data<input name="day" type="date" defaultValue={dayOf(editing)} /></label><label>Godzina<input name="time" type="time" defaultValue={editing.time} /></label></div></Edit>}
    </>
  );
}

function Calendar({ tab, items, act, party }) {
  const event = party.startsAt?.toDate();
  const [day, setDay] = useState(event ?? new Date());
  const [editing, edit] = useEdit(items);
  const year = day.getFullYear(), month = day.getMonth(), key = dayKey(day);
  const count = new Date(year, month + 1, 0).getDate(), offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const notes = items.filter((i) => i.day === key);
  return (
    <>
      <div class="head"><button class="icon" aria-label="Poprzedni miesiąc" onClick={() => setDay(new Date(year, month - 1, 1))}>‹</button><h3>{day.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}</h3><button class="icon" aria-label="Następny miesiąc" onClick={() => setDay(new Date(year, month + 1, 1))}>›</button></div>
      <div class="month">
        {['pn', 'wt', 'śr', 'cz', 'pt', 'so', 'nd'].map((w) => <span class="soft" key={w}>{w}</span>)}
        {Array.from({ length: count }, (_, i) => {
          const date = new Date(year, month, i + 1), has = items.some((n) => n.day === dayKey(date)), party = event && dayKey(event) === dayKey(date);
          return <button key={i} class={has || party ? 'has' : ''} style={i ? undefined : { gridColumnStart: offset + 1 }} aria-pressed={dayKey(date) === key} aria-label={date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' }) + (party ? ', impreza' : '') + (has ? ', jest notatka' : '')} onClick={() => setDay(date)}>{i + 1}</button>;
        })}
      </div>
      <div><h3>{day.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        {event && dayKey(event) === key && <p style="padding-top: 10px">Dzień imprezy, start o {event.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</p>}
        <ul class="list">{notes.map((item) => <li key={item.id}><Row item={item} onEdit={edit} /></li>)}</ul></div>
      <Add onAdd={({ text }) => act.addItem(tab.id, { text: need(text), day: key })}><input name="text" aria-label="Notatka" placeholder="Notatka do tego dnia" maxLength="300" /></Add>
      {editing && <Edit item={editing} act={act} onClose={() => edit(null)} read={(f) => ({ text: need(f.text), day: f.day || editing.day })}>
        <label>Notatka<input name="text" maxLength="300" defaultValue={editing.text} /></label><label>Dzień<input name="day" type="date" defaultValue={editing.day} /></label></Edit>}
    </>
  );
}

export const CONTENT = { shop: Shop, food: Food, tasks: Tasks, travel: Travel, guests: Guests, poll: Polls, music: Music, fun: Fun, cal: Calendar, budget: Budget, stats: Stats, files: Files };
