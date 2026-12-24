import { useEffect, useRef, useState } from 'preact/hooks';

// Imprezy zapamiętane w tej przeglądarce: [{ id, name, startsAt, key? }]
const KEY = 'partyfox.imprezy';
export const saved = {
  all() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  },
  put(entry) {
    const old = this.all();
    const same = old.find((p) => p.id === entry.id);
    this.write([{ ...same, ...entry }, ...old.filter((p) => p.id !== entry.id)]);
  },
  drop(id) { this.write(this.all().filter((p) => p.id !== id)); },
  write(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* tryb prywatny */ } }
};

let show = () => {};
export const say = (text, action) => show({ text, action });

export function Toast() {
  const [toast, setToast] = useState(null);
  const ref = useRef();
  show = setToast;
  useEffect(() => {
    if (!toast) return;
    ref.current.showPopover?.(); // nad otwartym oknem dialogowym
    const timer = setTimeout(() => setToast(null), toast.action ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <div role="status">
      {toast && <div class="toast" key={toast} ref={ref} popover="manual">{toast.text}{toast.action && <button onClick={() => { toast.action.run(); setToast(null); }}>{toast.action.label}</button>}</div>}
    </div>
  );
}

export function explain(error) {
  if (error.code === 'permission-denied') return 'Nie masz do tego dostępu.';
  if (error.code === 'unavailable' || error.code === 'auth/network-request-failed') return 'Brak połączenia. Spróbuj ponownie za chwilę.';
  return error.code ? 'Coś poszło nie tak. Spróbuj ponownie.' : error.message;
}

// Zapis w tle: ekran już pokazuje zmianę, więc mówimy tylko o błędach.
export const run = (promise) => promise.catch((error) => { console.error(error); say(explain(error)); });

export function Sheet({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div class="stack">
        <div class="head"><h2>{title}</h2><button class="icon plain" aria-label="Zamknij" onClick={() => ref.current.close()}>×</button></div>
        {children}
      </div>
    </dialog>
  );
}

// Formularz: zbiera pola po nazwach i pokazuje błąd nad przyciskiem.
export function Form({ onSubmit, submit, children, class: cls = 'stack' }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setError(''); setBusy(true);
    try {
      await onSubmit(Object.fromEntries(new FormData(form)), form);
    } catch (problem) {
      console.error(problem);
      setError(explain(problem));
    }
    setBusy(false);
  };
  return (
    <form class={cls} onSubmit={send}>
      {children}
      {error && <p class="error" role="alert">{error}</p>}
      <button class="go" disabled={busy}>{busy ? 'Chwila…' : submit}</button>
    </form>
  );
}

export const people = (n) => n + (n === 1 ? ' osoba' : n % 10 > 1 && n % 10 < 5 && (n < 12 || n > 14) ? ' osoby' : ' osób');
export const longDate = (date) => date.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
export const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const toInput = (date) => date ? `${dayKey(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : '';
export const siteUrl = () => location.origin + location.pathname;
