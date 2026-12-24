import '@fontsource/marcellus/latin.css';
import '@fontsource/marcellus/latin-ext.css';
import '@fontsource-variable/figtree/wght.css';
import './style.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { db, signIn } from './firebase.js';
import { becomeAdmin, createParty, getAccess, getInvitation, joinParty, parseLink } from './party.js';
import { explain, Form, longDate, saved, say, Toast } from './lib.jsx';
import { Fox, FoxHead, Gold, Night } from './art.jsx';
import { PartyFields, readParty } from './forms.jsx';
import { Party } from './Party.jsx';

function Message({ title, text, children }) {
  return <main class="center"><Fox size={120} /><h1>{title}</h1>{text && <p class="soft">{text}</p>}{children}</main>;
}

function Home({ uid }) {
  const [adding, setAdding] = useState(false);
  const list = saved.all();
  const create = async (fields) => {
    const party = await readParty(fields);
    const { partyId, adminKey } = await createParty(db, uid, { ...party, hostName: fields.nick, pass: fields.pass });
    saved.put({ id: partyId, key: adminKey, name: party.name, startsAt: party.startsAt?.getTime() ?? null });
    location.hash = partyId;
  };
  if (adding) return (
    <main class="wrap">
      <div class="head"><h1>Nowa impreza</h1><button onClick={() => setAdding(false)}>Anuluj</button></div>
      <Form onSubmit={create} submit="Utwórz imprezę">
        <PartyFields />
        <label>Twój nick<input name="nick" required maxLength="40" autocomplete="nickname" /></label>
        <label>Hasło dla gości<input name="pass" required minLength="4" maxLength="60" autocomplete="off" autocapitalize="none" /><small>Goście podają je przy pierwszym wejściu. Wielkość liter nie ma znaczenia.</small></label>
      </Form>
    </main>
  );
  return (
    <main class="wrap">
      <div class="head" style="justify-content: flex-start"><Fox size={62} /><h1>Partyfox</h1></div>
      {list.length === 0 && <p class="soft">Tu pojawią się Twoje imprezy. Utwórz pierwszą albo otwórz link z zaproszeniem.</p>}
      {list.map((party) => (
        <button class="card" key={party.id} onClick={() => { location.hash = party.id; }}>
          <h2>{party.name}</h2>
          <p class="soft">{party.startsAt ? longDate(new Date(party.startsAt)) : 'Termin wkrótce'}</p>
          <svg class="strip" viewBox="0 -6 400 372" aria-hidden="true" style="right: -28px; bottom: -34px"><FoxHead width={6} /></svg>
        </button>
      ))}
      <button class="go" onClick={() => setAdding(true)}>Nowa impreza</button>
    </main>
  );
}

function Invitation({ uid, invitation, isAdmin, onJoined }) {
  const [open, setOpen] = useState(false);
  const when = invitation.startsAt?.toDate();
  const join = async ({ nick, pass }) => {
    const { guestId, known } = await joinParty(db, uid, invitation.id, nick, pass);
    saved.put({ id: invitation.id, name: invitation.name, startsAt: when?.getTime() ?? null });
    if (known) say('Witaj ponownie. Ten nick był już na liście gości.');
    onJoined(guestId);
  };
  if (!open) return (
    <main class="invite">
      <Night shadow label="Lis w cieniu na tle księżyca, świecą tylko jego oczy" />
      <div class="wrap top"><h1>Ktoś trafił na Twój trop</h1></div>
      <div class="wrap bottom"><p>Tylko dla wtajemniczonych.</p><button class="go" onClick={() => { setOpen(true); scrollTo(0, 0); }}>Otwórz zaproszenie</button></div>
    </main>
  );
  return (
    <main class="invite opened">
      <Night label="Lis na tle księżyca" view="0 130 400 440" />
      <div class="wrap bottom">
        <div class="stack" style="gap: 10px"><h1>{invitation.name}</h1>{when && <p class="when">{longDate(when)}</p>}<p class="soft">Miejsce poznasz po podaniu hasła.</p></div>
        <Form onSubmit={join} submit="Wchodzę">
          <label>Twój nick<input name="nick" required maxLength="40" autocomplete="nickname" /></label>
          <label>Hasło<input name="pass" required maxLength="60" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck={false} />
            <small>{isAdmin ? 'Hasło, które ustalasz dla gości.' : 'Zna je osoba, która Cię zaprosiła.'}</small></label>
        </Form>
      </div>
    </main>
  );
}

function Route({ uid, link }) {
  const [view, setView] = useState({ step: 'loading' });
  const { partyId, adminKey } = link;
  const load = async () => {
    setView({ step: 'loading' });
    try {
      const invitation = await getInvitation(db, partyId);
      if (!invitation) { saved.drop(partyId); return setView({ step: 'missing' }); }
      if (adminKey) {
        await becomeAdmin(db, uid, partyId, adminKey);
        saved.put({ id: partyId, key: adminKey, name: invitation.name, startsAt: invitation.startsAt?.toMillis() ?? null });
        history.replaceState(null, '', '#' + partyId); // klucz nie zostaje w pasku adresu
      }
      setView({ step: 'ready', invitation, ...await getAccess(db, uid, partyId) });
    } catch (error) {
      console.error(error);
      setView({ step: 'error', text: explain(error) });
    }
  };
  useEffect(() => { load(); }, [partyId, adminKey]);

  if (view.step === 'loading') return <Message title="Lis szuka tropu…" />;
  if (view.step === 'missing') return <Message title="Ten trop się urywa" text="Tej imprezy już nie ma albo link jest niepełny."><a href="#">Moje imprezy</a></Message>;
  if (view.step === 'error') return <Message title="Nie udało się wejść" text={view.text}><button class="go" onClick={load}>Spróbuj ponownie</button></Message>;
  if (!view.guestId) return <Invitation uid={uid} invitation={view.invitation} isAdmin={view.isAdmin} onJoined={(guestId) => { setView({ ...view, guestId }); scrollTo(0, 0); }} />;
  return <Party uid={uid} partyId={partyId} me={view.guestId} isAdmin={view.isAdmin} onLost={load} />;
}

function App() {
  const [uid, setUid] = useState(null);
  const [error, setError] = useState(null);
  const [hash, setHash] = useState(location.hash);
  const start = () => { setError(null); signIn().then(setUid, (problem) => { console.error(problem); setError(explain(problem)); }); };
  useEffect(() => {
    start();
    const change = () => { setHash(location.hash); scrollTo(0, 0); };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  const link = parseLink(hash);
  let page;
  if (error) page = <Message title="Nie udało się połączyć" text={error}><button class="go" onClick={start}>Spróbuj ponownie</button></Message>;
  else if (!uid) page = <Message title="Lis szuka tropu…" />;
  else if (link) page = <Route key={link.partyId} uid={uid} link={link} />;
  else if (hash.length > 1) page = <Message title="Ten trop się urywa" text="Link jest niepełny. Poproś o niego jeszcze raz."><a href="#">Moje imprezy</a></Message>;
  else page = <Home uid={uid} />;
  return <><Gold />{page}<Toast /></>;
}

render(<App />, document.getElementById('app'));
