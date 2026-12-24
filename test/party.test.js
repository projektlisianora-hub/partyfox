import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, setDoc, updateDoc } from 'firebase/firestore';
import {
  becomeAdmin, createParty, getAccess, getInvitation, joinParty, makeLink, parseLink, partyActions, watchParty
} from '../src/party.js';

const apps = [];
async function person(name) {
  const app = initializeApp({ projectId: 'demo-partyfox', apiKey: 'demo' }, name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { db, uid: (await signInAnonymously(auth)).user.uid };
}
const denied = (promise) => assert.rejects(promise, { code: 'permission-denied' });

// Czeka, aż stan u danej osoby spełni warunek.
function watcher(who, partyId) {
  let latest, waiting = [];
  const stop = watchParty(who.db, partyId, (state) => {
    latest = state;
    waiting = waiting.filter((w) => !(w.check(state) && (w.resolve(state), true)));
  }, () => {});
  return {
    stop,
    until: (check) => latest && check(latest) ? Promise.resolve(latest) : new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Zmiana nie dotarła w 5 s: ' + check)), 5000);
      waiting.push({ check, resolve: (state) => { clearTimeout(timer); resolve(state); } });
    })
  };
}

let lis, ola, obcy, partyId, adminKey, host, guest;
before(async () => {
  [lis, ola, obcy] = await Promise.all(['lis', 'ola', 'obcy'].map(person));
  ({ partyId, adminKey } = await createParty(lis.db, lis.uid, {
    name: 'Sylwester', hostName: 'Lis', pass: 'Rudy Ogon', startsAt: new Date(2026, 11, 31, 20), place: 'Nora'
  }));
  host = partyActions(lis.db, lis.uid, partyId);
  guest = partyActions(ola.db, ola.uid, partyId);
});
after(() => Promise.all(apps.map(deleteApp)));

test('link', () => {
  assert.deepEqual(parseLink(new URL(makeLink('https://x.pl/partyfox/#stare', partyId)).hash), { partyId, adminKey: null });
  assert.deepEqual(parseLink('#' + partyId + '.' + adminKey), { partyId, adminKey });
  assert.equal(parseLink('#costam'), null);
});

test('przed dołączeniem widać tylko zaproszenie', async () => {
  assert.equal(Object.keys(await getInvitation(ola.db, partyId)).sort().join(), 'createdAt,createdBy,id,name,startsAt');
  await denied(getDocs(collection(obcy.db, 'parties')));
  for (const name of ['guests', 'tabs', 'items', 'members']) await denied(getDocs(collection(obcy.db, 'parties', partyId, name)));
  await denied(getDoc(doc(obcy.db, 'parties', partyId, 'private', 'access')));
  await denied(getDoc(doc(obcy.db, 'parties', partyId, 'details', 'main')));
  await denied(partyActions(obcy.db, obcy.uid, partyId).addItem('t', { text: 'x' }));
});

test('dołączenie i zmiany na żywo w obie strony', async () => {
  await assert.rejects(joinParty(obcy.db, obcy.uid, partyId, 'Obcy', 'zgaduję'), /właściwe hasło/);
  await assert.rejects(joinParty(obcy.db, obcy.uid, partyId, 'Lis', 'zgaduję'), /właściwe hasło/);
  assert.deepEqual(await joinParty(ola.db, ola.uid, partyId, '  Ola ', ' rudy ogon '), { guestId: 'ola', known: false });
  assert.deepEqual(await getAccess(ola.db, ola.uid, partyId), { isAdmin: false, guestId: 'ola' });
  const atLis = watcher(lis, partyId), atOla = watcher(ola, partyId);
  const start = await atLis.until((s) => s.guests.length === 2);
  assert.deepEqual(start.guests.map((g) => g.name), ['Lis', 'Ola']);
  assert.equal(start.tabs.length, 8);
  assert.equal(start.party.place, 'Nora');
  const food = start.tabs.find((t) => t.kind === 'food').id;

  await guest.addItem(food, { text: 'Bigos', by: null });
  const { items: [bigos] } = await atLis.until((s) => s.items.length === 1);
  const results = await Promise.all([host.claim(bigos.id, 'lis'), guest.claim(bigos.id, 'ola')]);
  assert.equal(results.filter(Boolean).length, 1);

  await host.addItem(start.tabs.find((t) => t.kind === 'poll').id, { text: 'Motyw?', options: ['Las', 'Lata 20.'], votes: {} });
  const poll = (await atOla.until((s) => s.items.length === 2)).items.find((i) => i.options);
  await Promise.all([host.vote(poll.id, 'lis', 0), guest.vote(poll.id, 'ola', 1)]);
  const votes = (s) => s.items.find((i) => i.options)?.votes ?? {};
  await atLis.until((s) => votes(s).lis === 0 && votes(s).ola === 1);
  assert.equal(await guest.vote(poll.id, 'ola', 0), false);
  assert.equal((await getDoc(doc(lis.db, 'parties', partyId, 'items', poll.id))).data().votes.ola, 1);

  await denied(guest.addTab({ name: 'Zadania', color: '#86BFA8', kind: 'tasks', order: 8 }));
  await denied(host.addTab({ name: 'Zadania', color: '#86BFA8', kind: 'Zły rodzaj', order: 8 }));
  await host.addTab({ name: 'Zadania', color: '#86BFA8', kind: 'tasks', order: 8 });
  const tasks = (await atOla.until((s) => s.tabs.length === 9)).tabs.find((t) => t.kind === 'tasks').id;
  await guest.addItem(tasks, { text: 'Odebrać tort', by: null, done: false });
  const cake = (await atLis.until((s) => s.items.length === 3)).items.find((i) => i.tab === tasks).id;
  assert.equal(await host.claim(cake, 'lis'), true);
  assert.equal(await guest.claim(cake, 'ola'), false);
  await host.deleteTab(tasks);
  await atOla.until((s) => s.tabs.length === 8 && s.items.length === 2);

  await host.addTab({ name: 'Budżet', color: '#86BFA8', kind: 'budget', order: 8 });
  const budget = (await atOla.until((s) => s.tabs.length === 9)).tabs.find((t) => t.kind === 'budget').id;
  const payment = guest.addPayment(budget, 15000);
  await payment.saved;
  const seen = (await atLis.until((s) => s.items.length === 3)).items.find((i) => i.id === payment.id);
  assert.deepEqual(Object.keys(seen).sort(), ['createdAt', 'flow', 'id', 'price', 'tab', 'text']);
  assert.equal(seen.createdAt.toMillis(), 0);
  await denied(guest.updateItem(payment.id, { price: 1 }));
  await denied(guest.addItem(budget, { flow: 'pay', text: 'Wpłata', price: 100, by: 'ola' }));
  await denied(guest.addItem(budget, { flow: 'income', text: 'Kasa', price: 100 }));
  await host.addItem(budget, { flow: 'income', text: 'Kasa', price: 100 });
  await guest.addItem(budget, { flow: 'cost', text: 'Taca', price: 100, paidBy: 'ola' });
  const income = (await atOla.until((s) => s.items.length === 5)).items.find((i) => i.flow === 'income').id;
  await denied(guest.deleteItem(income));
  await guest.deleteItem(payment.id);
  await host.deleteTab(budget);
  await atOla.until((s) => s.tabs.length === 8 && s.items.length === 2);

  await host.updateParty({ name: 'Bal w norze' });
  await atOla.until((s) => s.party.name === 'Bal w norze');
  await host.deleteTab(food);
  const end = await atOla.until((s) => s.tabs.length === 7 && s.items.length === 1);
  assert.ok(end.items[0].options);
  atLis.stop(); atOla.stop();
});

test('transport: jedno miejsce na osobę i limit miejsc', async () => {
  const items = () => getDocs(collection(lis.db, 'parties', partyId, 'items'));
  const guests = ['lis', 'ola', 'kuba'];
  await host.addItem('t', { text: 'Auto Lisa', mode: 'own', by: 'lis', price: 12000, seats: 2, riders: { lis: true } });
  await host.addItem('t', { text: 'Pociąg 8:15', mode: 'train', price: 6000, seats: null, riders: {} });
  const rides = (await items()).docs.filter((d) => d.data().mode);
  const car = rides.find((d) => d.data().mode === 'own').id, train = rides.find((d) => d.data().mode === 'train').id;
  assert.equal(await guest.joinRide(train, 'ola', [], guests), true);
  const race = await Promise.all([guest.joinRide(car, 'ola', [train], guests), host.joinRide(car, 'kuba', [], guests)]);
  assert.equal(race.filter(Boolean).length, 1);
  const after = Object.fromEntries((await items()).docs.map((d) => [d.id, d.data()]));
  assert.equal(Object.keys(after[car].riders).length, 2);
  assert.equal('ola' in after[train].riders, !race[0]);
  await denied(updateDoc(doc(ola.db, 'parties', partyId, 'items', car), { riders: { lis: true, ola: true, kuba: true } }));
  await denied(guest.addItem('t', { text: 'Rakieta', mode: 'rocket', price: 1, riders: {} }));
  await guest.leaveRide(car, race[0] ? 'ola' : 'kuba');
});

test('załączniki', async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(65536));
  const blob = new Blob(Array(30).fill(bytes)); // 2 MB, trzy kawałki
  const meta = { tab: 't', item: '', name: 'bilet.pdf', type: 'application/pdf', thumb: '', by: 'ola' };
  const id = await guest.addFile(blob, meta);
  const list = async () => (await getDocs(collection(lis.db, 'parties', partyId, 'files'))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const [file] = await list();
  assert.equal(file.parts, 3);
  assert.deepEqual(Buffer.from(await (await host.readFile(file)).arrayBuffer()), Buffer.from(await blob.arrayBuffer()));
  const part = doc(obcy.db, 'parties', partyId, 'files', id, 'parts', '0');
  await denied(getDoc(part));
  await denied(getDocs(collection(obcy.db, 'parties', partyId, 'files')));
  await denied(partyActions(obcy.db, obcy.uid, partyId).addFile(new Blob(['x']), meta));
  await assert.rejects(guest.addFile(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)]), meta), /za duży/);
  await host.deleteFile(file);
  assert.equal((await list()).length, 0);
  assert.equal((await getDoc(doc(ola.db, 'parties', partyId, 'files', id, 'parts', '2'))).exists(), false);
});

test('kolejność zakładek', async () => {
  const ids = async () => (await getDocs(collection(ola.db, 'parties', partyId, 'tabs'))).docs.sort((a, b) => a.data().order - b.data().order).map((d) => d.id);
  const next = (await ids()).reverse();
  await denied(guest.reorderTabs(next));
  await host.reorderTabs(next);
  assert.deepEqual(await ids(), next);
});

test('gość nie ma uprawnień organizatora', async () => {
  const [tab] = (await getDocs(collection(ola.db, 'parties', partyId, 'tabs'))).docs;
  await denied(guest.updateParty({ name: 'Moja' }));
  await denied(guest.updateTab(tab.id, { name: 'Moja' }));
  await denied(guest.deleteTab(tab.id));
  await denied(guest.removeGuest('lis'));
  await denied(guest.getSecrets());
  await denied(guest.setPass('nowe hasło'));
  await denied(guest.updateParty({ place: 'Gdzie indziej' }));
  await denied(guest.deleteParty());
  await denied(setDoc(doc(ola.db, 'parties', partyId, 'admins', ola.uid), { key: 'zgaduje-zgaduje-zgaduje' }));
  await denied(setDoc(doc(ola.db, 'parties', partyId, 'members', obcy.uid), { guestId: 'ola', pass: 'rudy ogon' }));
  await denied(setDoc(doc(obcy.db, 'parties', partyId, 'members', obcy.uid), { guestId: 'ola' }));
});

test('błędne dane są odrzucane', async () => {
  await denied(guest.addItem('t', { text: '' }));
  await denied(guest.addItem('t', { text: 'x', url: 'javascript:alert(1)' }));
  await denied(guest.addItem('t', { text: 'x', price: -5 }));
  await denied(guest.addItem('t', { text: 'x', cokolwiek: 1 }));
  await denied(updateDoc(doc(lis.db, 'parties', partyId), { createdBy: 'inny' }));
});

test('lista gości: duplikaty i limit 20 osób', async () => {
  await assert.rejects(host.addGuest('OLA'), /już na liście/);
  for (let i = 3; i <= 20; i++) await host.addGuest('Gość ' + i);
  await assert.rejects(host.addGuest('Gość 21'), /pełna/);
});

test('powrót z innego telefonu', async () => {
  const [phone, laptop] = await Promise.all(['ola-2', 'lis-2'].map(person));
  assert.deepEqual(await joinParty(phone.db, phone.uid, partyId, 'ola', 'rudy ogon'), { guestId: 'ola', known: true });
  await becomeAdmin(laptop.db, laptop.uid, partyId, (await host.getSecrets()).key);
  await partyActions(laptop.db, laptop.uid, partyId).updateParty({ note: 'Weź kapcie' });
  assert.equal((await getDoc(doc(phone.db, 'parties', partyId, 'details', 'main'))).data().note, 'Weź kapcie');
  assert.equal((await getDocs(collection(phone.db, 'parties', partyId, 'guests'))).size, 20);
});

test('zmiana hasła i usunięcie gościa', async () => {
  await host.setPass('Nowy trop');
  await assert.rejects(joinParty(obcy.db, obcy.uid, partyId, 'Ola', 'rudy ogon'), /właściwe hasło/);
  await getDocs(collection(ola.db, 'parties', partyId, 'items'));
  await host.removeGuest('ola');
  await denied(getDocs(collection(ola.db, 'parties', partyId, 'items')));
  await joinParty(ola.db, ola.uid, partyId, 'Ola', 'nowy trop');
});

test('usunięcie imprezy', async () => {
  await host.deleteParty();
  assert.equal(await getInvitation(ola.db, partyId), null);
});
