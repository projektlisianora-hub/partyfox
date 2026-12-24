import { useEffect, useMemo, useState } from 'preact/hooks';
import { db } from './firebase.js';
import { makeLink, partyActions, watchParty } from './party.js';
import { budgetOf, formatPrice, splitCosts } from './costs.js';
import { getForecast } from './weather.js';
import { Form, longDate, people, run, saved, say, Sheet, siteUrl } from './lib.jsx';
import { Fox, Night, NightStrip } from './art.jsx';
import { PartyFields, readParty } from './forms.jsx';
import { CONTENT, KINDS } from './tabs.jsx';
import { FilesContext } from './files.jsx';
import { OrderSheet } from './OrderSheet.jsx';

const COLORS = [['Miedziany', '#E39059'], ['Szałwiowy', '#86BFA8'], ['Różany', '#D397B6'], ['Błękitny', '#93B4E0'], ['Miodowy', '#E3BC68'], ['Srebrny', '#BFC3CC']];

async function copy(text) {
  try { await navigator.clipboard.writeText(text); say('Skopiowano'); } catch { say('Nie udało się skopiować. Zaznacz tekst ręcznie.'); }
}

function Countdown({ date }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(timer); }, []);
  const minutes = Math.ceil((date - now) / 60000);
  if (minutes <= 0) return <p class="when" style="margin-top: 18px">{minutes > -720 ? 'Zabawa trwa' : 'To już wspomnienie'}</p>;
  const parts = [[Math.floor(minutes / 1440), 'dni'], [Math.floor(minutes / 60) % 24, 'godz.'], [minutes % 60, 'min']];
  return <div class="clock" role="timer" aria-label="Czas do imprezy">{parts.map(([n, unit]) => <div key={unit}><b>{n}</b><span>{unit}</span></div>)}</div>;
}

function Weather({ party }) {
  const [forecast, setForecast] = useState(null);
  const date = party.startsAt?.toMillis();
  useEffect(() => {
    let current = true;
    setForecast(null);
    if (date && party.lat != null) getForecast(party.lat, party.lon, new Date(date)).then((f) => current && setForecast(f), () => {});
    return () => { current = false; };
  }, [date, party.lat, party.lon]);
  if (!forecast) return null;
  return <div><dt>Pogoda</dt><dd>{forecast.soon ? 'Prognoza pojawi się 15 dni przed imprezą' : forecast.text}</dd>{forecast.text && <a class="soft" href="https://open-meteo.com/">Open-Meteo</a>}</div>;
}

function Start({ state, me, isAdmin, onEdit, onTab }) {
  const { party, tabs, guests, items } = state;
  const ofKind = (kind) => { const ids = tabs.filter((t) => t.kind === kind).map((t) => t.id); return items.filter((i) => ids.includes(i.tab)); };
  const where = [party.place, party.city].filter(Boolean).join(', ');
  const guestsTab = tabs.find((t) => t.kind === 'guests'), foodTab = tabs.find((t) => t.kind === 'food'), shopTab = tabs.find((t) => t.kind === 'shop'), budgetTab = tabs.find((t) => t.kind === 'budget');
  const { left } = budgetOf(tabs, items, guests);
  const free = ofKind('food').filter((i) => !i.by).length;
  const mine = splitCosts(ofKind('shop'), guests).people.find((p) => p.id === me)?.balance ?? 0;
  return (
    <>
      <div class="head"><h2>O imprezie</h2>{isAdmin && <button onClick={onEdit}>Edytuj</button>}</div>
      {party.note && <p style="white-space: pre-line">{party.note}</p>}
      <dl class="facts">
        <div><dt>Kiedy</dt><dd>{party.startsAt ? longDate(party.startsAt.toDate()) : 'Termin wkrótce'}</dd></div>
        <div><dt>Gdzie</dt><dd>{where || 'Miejsce wkrótce'}</dd>{where && <a href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(where)} target="_blank" rel="noopener">Mapa</a>}</div>
        <Weather party={party} />
        <div><dt>Goście</dt><dd>{people(guests.length)}</dd>{guestsTab && <button class="plain" onClick={() => onTab(guestsTab.id)}>Lista</button>}</div>
      </dl>
      <div class="two">
        {foodTab && <button class="panel" style="text-align: left; border: 0" onClick={() => onTab(foodTab.id)}><span class="big">{free}</span><br /><span class="soft">wolnych potraw do wzięcia</span></button>}
        {budgetTab && <button class="panel" style="text-align: left; border: 0" onClick={() => onTab(budgetTab.id)}><span class="big">{formatPrice(Math.abs(left))}</span><br /><span class="soft">{left < 0 ? 'brakuje w budżecie' : 'zostało w budżecie'}</span></button>}
        {!budgetTab && shopTab && <button class="panel" style="text-align: left; border: 0" onClick={() => onTab(shopTab.id)}><span class="big">{formatPrice(Math.abs(mine))}</span><br /><span class="soft">{mine > 0 ? 'do zwrotu dla Ciebie' : mine < 0 ? 'do dopłaty za zakupy' : 'zakupy rozliczone'}</span></button>}
      </div>
    </>
  );
}

function TabSheet({ tab, tabs, act, hasFiles, onClose, onOpen, onOrder }) {
  const [color, setColor] = useState(tab?.color ?? COLORS[2][1]);
  const [kind, setKind] = useState(tab?.kind ?? 'shop');
  const [sure, setSure] = useState(false);
  const save = async ({ name }) => {
    const fields = { name: name.trim() || KINDS[kind], color, kind };
    if (tab) run(act.updateTab(tab.id, fields));
    else run(act.addTab({ ...fields, order: Math.max(-1, ...tabs.map((t) => t.order)) + 1 }).catch((error) => {
      throw error.code === 'permission-denied' ? new Error('Ta zakładka wymaga nowej wersji reguł w Firebase.') : error;
    }));
    onClose();
  };
  return (
    <Sheet title={tab ? 'Edytuj zakładkę' : 'Nowa zakładka'} onClose={onClose}>
      <Form onSubmit={save} submit="Zapisz zakładkę">
        <label>Nazwa<input name="name" maxLength="40" defaultValue={tab?.name} placeholder={KINDS[kind]} /></label>
        <div class="stack" style="gap: 8px"><b>Kolor</b><div class="swatches">{COLORS.map(([name, hex]) => <button type="button" key={hex} aria-label={name} aria-pressed={color === hex} style={{ background: hex }} onClick={() => setColor(hex)} />)}</div></div>
        {!tab && <div class="stack" style="gap: 8px"><b>Zawartość</b><div class="two kinds">{Object.entries(KINDS).filter(([id]) => (hasFiles || id !== 'files') && !(['budget', 'stats'].includes(id) && tabs.some((t) => t.kind === id))).map(([id, name]) => <button type="button" key={id} aria-pressed={kind === id} onClick={() => setKind(id)}>{name}</button>)}</div></div>}
      </Form>
      {tabs.length > 1 && <button onClick={onOrder}>Zmień kolejność zakładek</button>}
      {tab && (sure
        ? <><p>Zniknie też cała zawartość zakładki. Tego nie można cofnąć.</p><button class="danger" onClick={() => { run(act.deleteTab(tab.id)); onOpen('start'); onClose(); }}>Tak, usuń zakładkę</button></>
        : <button class="danger" onClick={() => setSure(true)}>Usuń zakładkę</button>)}
    </Sheet>
  );
}

function ShareSheet({ partyId, onClose }) {
  const text = `Ktoś trafił na Twój trop.\n\nProwadzi w jedno miejsce, jednej nocy i tylko dla wtajemniczonych. Nie przekazuj go dalej.\n\n${makeLink(siteUrl(), partyId)}`;
  return (
    <Sheet title="Wyślij trop" onClose={onClose}>
      <div class="message"><Night shadow label="Lis w cieniu" view="0 235 400 230" align="xMidYMid" /><p>{text}</p></div>
      {navigator.share && <button class="go" onClick={() => navigator.share({ text }).catch(() => {})}>Wyślij</button>}
      <button onClick={() => copy(text)}>Kopiuj wiadomość</button>
      <p class="soft">Hasło podaj osobno. Bez niego link pokazuje tylko nazwę i datę.</p>
    </Sheet>
  );
}

function PartySheet({ party, partyId, act, onClose }) {
  const [secrets, setSecrets] = useState(null);
  const [sure, setSure] = useState(false);
  useEffect(() => { run(act.getSecrets().then(setSecrets)); }, []);
  const save = async (fields) => { const next = await readParty(fields, party); run(act.updateParty(next)); onClose(); };
  return (
    <Sheet title="Ustawienia imprezy" onClose={onClose}>
      <Form onSubmit={save} submit="Zapisz"><PartyFields party={party} /></Form>
      {secrets && <>
        <h3>Hasło dla gości</h3>
        <Form submit="Zmień hasło" onSubmit={async ({ pass }) => { await act.setPass(pass); say('Hasło zmienione'); }}>
          <label>Hasło<input name="pass" required minLength="4" maxLength="60" autocomplete="off" autocapitalize="none" defaultValue={secrets.pass} /><small>Osoby, które już weszły, nie muszą go podawać ponownie.</small></label>
        </Form>
        <h3>Twój link organizatora</h3>
        <p class="soft">Zapisz go w bezpiecznym miejscu i nie wysyłaj gościom. Pozwala zarządzać imprezą z innego telefonu lub po wyczyszczeniu przeglądarki.</p>
        <button onClick={() => copy(makeLink(siteUrl(), partyId, secrets.key))}>Kopiuj link organizatora</button>
      </>}
      {sure
        ? <><p>Impreza zniknie u wszystkich. Tego nie można cofnąć.</p><button class="danger" onClick={() => { saved.drop(partyId); run(act.deleteParty()); location.hash = ''; }}>Tak, usuń imprezę</button></>
        : <button class="danger" onClick={() => setSure(true)}>Usuń imprezę</button>}
    </Sheet>
  );
}

export function Party({ uid, partyId, me, isAdmin, onLost }) {
  const [state, setState] = useState(null);
  const [tabId, setTabId] = useState('start');
  const [sheet, setSheet] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const act = useMemo(() => partyActions(db, uid, partyId), [uid, partyId]);

  useEffect(() => {
    const network = () => setOnline(navigator.onLine);
    addEventListener('online', network); addEventListener('offline', network);
    let lost = false;
    const stop = watchParty(db, partyId, (next) => {
      if (next.party) { setState(next); saved.put({ id: partyId, name: next.party.name, startsAt: next.party.startsAt?.toMillis() ?? null }); }
    }, (error) => { console.error(error); if (!lost) { lost = true; onLost(); } }); // np. impreza usunięta albo dostęp odebrany
    return () => { stop(); removeEventListener('online', network); removeEventListener('offline', network); };
  }, [partyId]);

  if (!state) return <main class="center"><Fox size={120} /><h1>Lis szuka tropu…</h1></main>;
  const { party, tabs, guests, items, files } = state;
  const tab = tabs.find((t) => t.id === tabId);
  const Content = tab && CONTENT[tab.kind];
  const open = (id) => { setTabId(id); scrollTo(0, 0); };
  const nameOf = (id) => guests.find((g) => g.id === id)?.name ?? 'ktoś spoza listy';
  const button = (id, name, color) => <button key={id} aria-current={(tab?.id ?? 'start') === id ? 'page' : undefined} style={{ '--tab': color }} onClick={(e) => { open(id); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' }); }}>{name}</button>;

  return (
    <FilesContext.Provider value={{ files, act, me, nameOf }}><div style={{ '--accent': tab?.color ?? '#F2DCA6' }}>
      <header class="party"><NightStrip />
        <div class="wrap">
          <div class="bar"><button class="plain" onClick={() => { location.hash = ''; }}>‹ Imprezy</button>{isAdmin && <button class="go" onClick={() => setSheet('share')}>Zaproś</button>}</div>
          <h1>{party.name}</h1>
          {!tab && party.startsAt && <Countdown date={party.startsAt.toDate()} />}
        </div>
      </header>
      <nav class="tabs" aria-label="Zakładki"><div class="wrap">
        {button('start', 'Start', '#F2DCA6')}
        {tabs.map((t) => button(t.id, t.name, t.color))}
        {isAdmin && <button class="icon" aria-label="Dodaj zakładkę" onClick={() => setSheet('new')}>+</button>}
        {isAdmin && tabs.length > 1 && <button class="icon" aria-label="Zmień kolejność zakładek" onClick={() => setSheet('order')}>⇄</button>}
      </div></nav>
      <div class="rule" />
      <main class="wrap">
        {!online && <p class="sync" role="status">Brak internetu. Twoje zmiany wyślą się, gdy wróci.</p>}
        {!tab && <Start state={state} me={me} isAdmin={isAdmin} onEdit={() => setSheet('party')} onTab={open} />}
        {tab && <div class="head"><h2>{tab.name}</h2>{isAdmin && <button onClick={() => setSheet('tab')}>Edytuj zakładkę</button>}</div>}
        {tab && !Content && <p class="soft">Odśwież stronę, żeby zobaczyć tę zakładkę.</p>}
        {Content && <Content key={tab.id} tab={tab} items={items.filter((i) => i.tab === tab.id)} all={items} tabs={tabs} guests={guests} me={me} isAdmin={isAdmin} act={act} nameOf={nameOf} party={party} />}
      </main>
      {sheet === 'share' && <ShareSheet partyId={partyId} onClose={() => setSheet(null)} />}
      {sheet === 'party' && <PartySheet party={party} partyId={partyId} act={act} onClose={() => setSheet(null)} />}
      {(sheet === 'new' || (sheet === 'tab' && tab)) && <TabSheet tab={sheet === 'tab' ? tab : null} tabs={tabs} act={act} hasFiles={!!files} onClose={() => setSheet((now) => now === 'order' ? now : null)} onOpen={open} onOrder={() => setSheet('order')} />}
      {sheet === 'order' && <OrderSheet tabs={tabs} act={act} onClose={() => setSheet(null)} />}
    </div></FilesContext.Provider>
  );
}
