import { useRef, useState } from 'preact/hooks';
import { run, Sheet } from './lib.jsx';

const STEP = 64; // wysokość wiersza z odstępem

export function OrderSheet({ tabs, act, onClose }) {
  const [ids, setIds] = useState(tabs.map((t) => t.id));
  const [held, setHeld] = useState(null);
  const drag = useRef(null);
  const place = (list, id, to) => { const rest = list.filter((x) => x !== id); rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id); return rest; };
  const save = () => {
    // Zakładki dodane lub usunięte w międzyczasie przez drugie urządzenie.
    const known = ids.filter((id) => tabs.some((t) => t.id === id));
    run(act.reorderTabs([...known, ...tabs.map((t) => t.id).filter((id) => !known.includes(id))]));
    onClose();
  };
  const start = (id) => (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, from: ids.indexOf(id) }; setHeld(id); };
  const move = (id) => (e) => { if (drag.current) { const to = drag.current.from + Math.round((e.clientY - drag.current.y) / STEP); setIds((list) => list.indexOf(id) === to ? list : place(list, id, to)); } };
  const end = () => { drag.current = null; setHeld(null); };
  return (
    <Sheet title="Kolejność zakładek" onClose={onClose}>
      <p class="soft">Przeciągnij zakładkę albo użyj strzałek. „Start” jest zawsze pierwszy.</p>
      <ul class="order">{ids.map((id, i) => {
        const tab = tabs.find((t) => t.id === id);
        return tab && (
          <li key={id} class={held === id ? 'held' : ''} style={{ '--tab': tab.color }}>
            <span class="grip" onPointerDown={start(id)} onPointerMove={move(id)} onPointerUp={end} onPointerCancel={end}>
              <svg viewBox="0 0 16 16" width="16" height="16" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" /></svg>{tab.name}
            </span>
            <button class="icon" aria-label={'Wyżej: ' + tab.name} disabled={i === 0} onClick={() => setIds(place(ids, id, i - 1))}>↑</button>
            <button class="icon" aria-label={'Niżej: ' + tab.name} disabled={i === ids.length - 1} onClick={() => setIds(place(ids, id, i + 1))}>↓</button>
          </li>);
      })}</ul>
      <button class="go" onClick={save}>Zapisz kolejność</button>
    </Sheet>
  );
}
