import {
  Bytes, collection, deleteField, doc, getDoc, getDocs, onSnapshot, query,
  runTransaction, serverTimestamp, Timestamp, updateDoc, where, writeBatch
} from 'firebase/firestore';

export const MAX_GUESTS = 20;
export const MAX_FILE = 5 * 1024 * 1024;
const PART = 900000; // Firestore mieści w dokumencie najwyżej 1 MB

export const DEFAULT_TABS = [
  { name: 'Zakupy', color: '#86BFA8', kind: 'shop' },
  { name: 'Potrawy', color: '#E39059', kind: 'food' },
  { name: 'Transport', color: '#BFC3CC', kind: 'travel' },
  { name: 'Goście', color: '#93B4E0', kind: 'guests' },
  { name: 'PartyCourt', color: '#D397B6', kind: 'poll' },
  { name: 'Playlista', color: '#E3BC68', kind: 'music' },
  { name: 'Atrakcje', color: '#E39059', kind: 'fun' },
  { name: 'Kalendarz', color: '#BFC3CC', kind: 'cal' }
];

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 znaki, bez mylących l, o, 0, 1

export function randomId(length = 24) {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte % 32]).join('');
}

// To samo imię daje ten sam identyfikator, więc powrót z innego telefonu
// nie tworzy drugiej osoby na liście.
export function guestIdFor(name) {
  const plain = name.trim().toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '');
  return plain.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

function cleanName(name) {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!guestIdFor(clean)) throw new Error('Wpisz swój nick.');
  return clean;
}

// Hasło łatwo wpisać na telefonie: wielkość liter i spacje na końcach nie grają roli.
export function cleanPass(pass) {
  const clean = pass.trim().toLowerCase();
  if (clean.length < 4) throw new Error('Hasło musi mieć co najmniej 4 znaki.');
  if (clean.length > 60) throw new Error('Hasło może mieć najwyżej 60 znaków.');
  return clean;
}

// Link gościa: #<impreza>. Link organizatora: #<impreza>.<klucz>
export function parseLink(hash) {
  const match = /^#?([a-z0-9]{20,})(?:\.([a-z0-9]{20,}))?$/.exec(hash);
  return match ? { partyId: match[1], adminKey: match[2] || null } : null;
}

export function makeLink(baseUrl, partyId, adminKey) {
  return baseUrl.split('#')[0] + '#' + partyId + (adminKey ? '.' + adminKey : '');
}

export async function createParty(db, uid, { name, startsAt = null, place = '', city = '', lat = null, lon = null, note = '', hostName, pass }) {
  const partyId = randomId();
  const adminKey = randomId();
  const host = cleanName(hostName);
  const password = cleanPass(pass);
  const hostId = guestIdFor(host);
  const party = doc(db, 'parties', partyId);
  const batch = writeBatch(db);
  batch.set(party, {
    name: name.trim(), createdBy: uid,
    startsAt: startsAt ? Timestamp.fromDate(startsAt) : null, createdAt: serverTimestamp()
  });
  batch.set(doc(party, 'details', 'main'), { place, city, lat, lon, note });
  batch.set(doc(party, 'private', 'access'), { key: adminKey, pass: password });
  batch.set(doc(party, 'admins', uid), { key: adminKey });
  batch.set(doc(party, 'members', uid), { guestId: hostId, pass: password });
  batch.set(doc(party, 'guests', hostId), { name: host, createdAt: serverTimestamp() });
  await batch.commit();

  // Zakładki osobno: reguły sprawdzają, czy organizator już istnieje.
  const tabs = writeBatch(db);
  DEFAULT_TABS.forEach((tab, order) => tabs.set(doc(collection(party, 'tabs')), { ...tab, order }));
  await tabs.commit();
  return { partyId, adminKey };
}

// Dane na zaproszenie, dostępne przed dołączeniem.
export async function getInvitation(db, partyId) {
  const snapshot = await getDoc(doc(db, 'parties', partyId));
  return snapshot.exists() ? { id: partyId, ...snapshot.data() } : null;
}

export async function becomeAdmin(db, uid, partyId, adminKey) {
  const ref = doc(db, 'parties', partyId, 'admins', uid);
  if ((await getDoc(ref)).exists()) return;
  await writeBatch(db).set(ref, { key: adminKey }).commit();
}

export async function getAccess(db, uid, partyId) {
  const [admin, member] = await Promise.all([
    getDoc(doc(db, 'parties', partyId, 'admins', uid)),
    getDoc(doc(db, 'parties', partyId, 'members', uid))
  ]);
  return { isAdmin: admin.exists(), guestId: member.exists() ? member.data().guestId : null };
}

// known = osoba była już na liście gości.
export async function joinParty(db, uid, partyId, name, pass) {
  const password = cleanPass(pass);
  const clean = cleanName(name);
  const guestId = guestIdFor(clean);
  const party = doc(db, 'parties', partyId);
  const join = (withGuest) => {
    const batch = writeBatch(db);
    if (withGuest) batch.set(doc(party, 'guests', guestId), { name: clean, createdAt: serverTimestamp() });
    batch.set(doc(party, 'members', uid), { guestId, pass: password });
    return batch.commit();
  };
  // Najpierw jako osoba już dopisana do listy. Reguły odmówią, jeśli jej tam nie ma.
  try {
    await join(false);
    return { guestId, known: true };
  } catch (error) {
    if (error.code !== 'permission-denied') throw error;
  }
  try {
    await join(true);
    return { guestId, known: false };
  } catch (error) {
    if (error.code === 'permission-denied') throw new Error('To nie jest właściwe hasło.');
    throw error;
  }
}

// Nasłuch na żywo. Wywołuje onChange przy każdej zmianie u kogokolwiek.
// saving = są zmiany, które nie dotarły jeszcze na serwer.
export function watchParty(db, partyId, onChange, onError) {
  const party = doc(db, 'parties', partyId);
  const state = { party: null, details: null, tabs: null, guests: null, items: null, files: null };
  const meta = {};
  const emit = () => {
    if (Object.values(state).some((value) => value === null)) return;
    const all = Object.values(meta);
    const { party: base, details, ...lists } = state;
    onChange({
      ...lists,
      party: base && { ...details, ...base },
      saving: all.some((m) => m.hasPendingWrites),
      offline: all.some((m) => m.fromCache)
    });
  };
  const time = (item) => item.createdAt?.toMillis() ?? Infinity;
  const sorters = {
    tabs: (a, b) => a.order - b.order || a.id.localeCompare(b.id),
    guests: (a, b) => time(a) - time(b) || a.id.localeCompare(b.id),
    items: (a, b) => time(a) - time(b) || a.id.localeCompare(b.id),
    files: (a, b) => time(a) - time(b) || a.id.localeCompare(b.id)
  };
  const options = { includeMetadataChanges: true };
  const stops = [onSnapshot(party, options, (snapshot) => {
    state.party = snapshot.exists() ? { id: partyId, ...snapshot.data() } : false; // false: impreza usunięta
    meta.party = snapshot.metadata;
    emit();
  }, onError), onSnapshot(doc(party, 'details', 'main'), options, (snapshot) => {
    state.details = snapshot.data() ?? {};
    meta.details = snapshot.metadata;
    emit();
  }, onError)];
  for (const name of Object.keys(sorters)) {
    stops.push(onSnapshot(collection(party, name), options, (snapshot) => {
      state[name] = snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).sort(sorters[name]);
      meta[name] = snapshot.metadata;
      emit();
    }, name !== 'files' ? onError : () => {
      // Starsza wersja reguł w konsoli: aplikacja działa dalej, tylko bez załączników.
      state.files = false;
      emit();
    }));
  }
  return () => stops.forEach((stop) => stop());
}

// Zapisy użytkownika. Obietnica kończy się po potwierdzeniu przez serwer,
// a ekran odświeża się od razu przez watchParty.
export function partyActions(db, uid, partyId) {
  const party = doc(db, 'parties', partyId);
  const item = (id) => doc(party, 'items', id);
  const removeAll = async (refs) => {
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  };
  const removeFiles = async (source) => {
    const found = await getDocs(source).catch((error) => { if (error.code === 'permission-denied') return { docs: [] }; throw error; });
    for (const file of found.docs) await removeAll([file.ref, ...Array.from({ length: file.data().parts }, (_, i) => doc(file.ref, 'parts', String(i)))]);
  };
  const refsOf = async (source) => (await getDocs(source)).docs.map((d) => d.ref);

  return {
    updateParty({ name, startsAt, ...details }) {
      const batch = writeBatch(db);
      const base = {};
      if (name !== undefined) base.name = name;
      if (startsAt !== undefined) base.startsAt = startsAt && Timestamp.fromDate(startsAt);
      if (Object.keys(base).length) batch.update(party, base);
      if (Object.keys(details).length) batch.update(doc(party, 'details', 'main'), details);
      return batch.commit();
    },
    // { key, pass }, tylko dla organizatora.
    getSecrets: async () => (await getDoc(doc(party, 'private', 'access'))).data(),
    // Osoby, które już weszły, zostają. Nowe hasło obowiązuje kolejne.
    setPass: (pass) => updateDoc(doc(party, 'private', 'access'), { pass: cleanPass(pass) }),

    addTab: (tab) => writeBatch(db).set(doc(collection(party, 'tabs')), tab).commit(),
    updateTab: (id, changes) => updateDoc(doc(party, 'tabs', id), changes),
    // ids w nowej kolejności.
    reorderTabs(ids) {
      const batch = writeBatch(db);
      ids.forEach((id, order) => batch.update(doc(party, 'tabs', id), { order }));
      return batch.commit();
    },
    async deleteTab(id) {
      await removeFiles(query(collection(party, 'files'), where('tab', '==', id)));
      await removeAll(await refsOf(query(collection(party, 'items'), where('tab', '==', id))));
      await removeAll([doc(party, 'tabs', id)]);
    },

    async addGuest(name) {
      const clean = cleanName(name);
      const ref = doc(party, 'guests', guestIdFor(clean));
      const guests = await getDocs(collection(party, 'guests'));
      if (guests.docs.some((d) => d.id === ref.id)) throw new Error('Ta osoba jest już na liście.');
      if (guests.size >= MAX_GUESTS) throw new Error('Lista gości jest pełna (20 osób).');
      await writeBatch(db).set(ref, { name: clean, createdAt: serverTimestamp() }).commit();
    },
    async removeGuest(id) {
      const members = await refsOf(query(collection(party, 'members'), where('guestId', '==', id)));
      await removeAll([...members, doc(party, 'guests', id)]);
    },

    addItem: (tab, fields) => writeBatch(db).set(doc(collection(party, 'items')), { ...fields, tab, createdAt: serverTimestamp() }).commit(),
    // Anonimowa wpłata: bez osoby i bez prawdziwej godziny. Zwraca id, żeby przeglądarka wpłacającego mogła ją wycofać.
    addPayment(tab, price) {
      const ref = doc(collection(party, 'items'));
      return { id: ref.id, saved: writeBatch(db).set(ref, { tab, flow: 'pay', text: 'Wpłata', price, createdAt: Timestamp.fromMillis(0) }).commit() };
    },
    updateItem: (id, changes) => updateDoc(item(id), changes),
    deleteItem: (id) => removeAll([item(id)]),
    // Cofnięcie usunięcia: wpis wraca na swoje miejsce.
    restoreItem: ({ id, ...fields }) => writeBatch(db).set(item(id), fields).commit(),

    // Pliki zakładki. meta: { tab, item: '', name, type, thumb, by }. Opis zapisujemy na końcu, więc nikt nie zobaczy pliku w połowie wysyłania.
    async addFile(blob, meta, onProgress = () => {}) {
      if (!blob.size) throw new Error('Ten plik jest pusty.');
      if (blob.size > MAX_FILE) throw new Error('Plik jest za duży. Limit to 5 MB.');
      const ref = doc(collection(party, 'files'));
      const parts = Math.ceil(blob.size / PART);
      const sent = [];
      try {
        for (let i = 0; i < parts; i++) {
          onProgress(i / parts);
          const data = Bytes.fromUint8Array(new Uint8Array(await blob.slice(i * PART, (i + 1) * PART).arrayBuffer()));
          const part = doc(ref, 'parts', String(i));
          await writeBatch(db).set(part, { data }).commit();
          sent.push(part);
        }
        await writeBatch(db).set(ref, { ...meta, size: blob.size, parts, createdAt: serverTimestamp() }).commit();
      } catch (error) {
        removeAll(sent).catch(() => {});
        throw error;
      }
      return ref.id;
    },
    async readFile({ id, parts, type }) {
      const pieces = await Promise.all(Array.from({ length: parts }, (_, i) => getDoc(doc(party, 'files', id, 'parts', String(i)))));
      if (pieces.some((piece) => !piece.exists())) throw new Error('Tego pliku już nie ma.');
      return new Blob(pieces.map((piece) => piece.data().data.toUint8Array()), { type });
    },
    deleteFile: ({ id, parts }) => removeAll([doc(party, 'files', id), ...Array.from({ length: parts }, (_, i) => doc(party, 'files', id, 'parts', String(i)))]),

    // „Ja to biorę”: przy jednoczesnym kliknięciu wygrywa pierwsza osoba.
    claim: (id, guestId) => runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(item(id));
      if (!snapshot.exists()) return false;
      const { by } = snapshot.data();
      if (by && by !== guestId) return false;
      transaction.update(item(id), { by: guestId });
      return true;
    }),
    release: (id) => updateDoc(item(id), { by: null }),

    // Zajmuje miejsce i zwalnia poprzednie, bo każdy jedzie jednym środkiem transportu.
    // Zwraca false, jeśli ktoś był szybszy i miejsc już nie ma.
    joinRide: (id, guestId, previousIds, guestIds) => runTransaction(db, async (transaction) => {
      const others = previousIds.filter((other) => other !== id);
      const [target, ...left] = await Promise.all([id, ...others].map((one) => transaction.get(item(one))));
      if (!target.exists()) return false;
      const { seats = null, riders } = target.data();
      // Osoby usunięte z listy gości nie blokują miejsc.
      const next = Object.fromEntries(Object.keys(riders).filter((rider) => guestIds.includes(rider)).map((rider) => [rider, true]));
      next[guestId] = true;
      if (seats !== null && Object.keys(next).length > seats) return false;
      left.filter((ride) => ride.exists()).forEach((ride) => transaction.update(ride.ref, { ['riders.' + guestId]: deleteField() }));
      transaction.update(target.ref, { riders: next });
      return true;
    }),
    leaveRide: (id, guestId) => updateDoc(item(id), { ['riders.' + guestId]: deleteField() }),

    // Jeden głos na osobę, bez możliwości zmiany. Zwraca false, jeśli ta osoba już głosowała.
    vote: (id, guestId, option) => runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(item(id));
      if (!snapshot.exists() || guestId in snapshot.data().votes) return false;
      transaction.update(item(id), { ['votes.' + guestId]: option });
      return true;
    }),

    async deleteParty() {
      await removeFiles(collection(party, 'files'));
      for (const name of ['items', 'tabs', 'guests']) await removeAll(await refsOf(collection(party, name)));
      await removeAll(await refsOf(collection(party, 'members')));
      // Na końcu, w jednej operacji: po niej nikt nie ma już praw do niczego.
      await removeAll([doc(party, 'details', 'main'), doc(party, 'private', 'access'), doc(party, 'admins', uid), party]);
    }
  };
}
