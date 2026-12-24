import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { explain, run, Sheet } from './lib.jsx';

// { files, act, me, nameOf }. files === false, gdy reguły w konsoli nie znają jeszcze załączników.
export const FilesContext = createContext({ files: false });

const PHOTO = /^image\/(jpeg|png|gif|webp)$/;
const sizeOf = (bytes) => bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';

function draw(bitmap, max, quality) {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { canvas, blob: () => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality)), url: () => canvas.toDataURL('image/jpeg', quality) };
}

// Zdjęcia z telefonu zmniejszamy, żeby szybko się wysyłały. Inne pliki idą bez zmian.
async function prepare(file) {
  const same = { blob: file, name: file.name.slice(-200) || 'plik', type: file.type.slice(0, 100), thumb: '' };
  if (!file.type.startsWith('image/')) return same;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return same;
  const thumb = draw(bitmap, 160, 0.7).url();
  const small = file.type === 'image/gif' ? null : await draw(bitmap, 1800, 0.82).blob();
  bitmap.close();
  if (!small || small.size >= file.size) return { ...same, thumb };
  return { blob: small, name: file.name.replace(/\.\w+$/, '').slice(-190) + '.jpg', type: 'image/jpeg', thumb };
}

function Viewer({ file, onClose }) {
  const { act, nameOf } = useContext(FilesContext);
  const [url, setUrl] = useState(null);
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const photo = PHOTO.test(file.type);
  useEffect(() => {
    let made;
    let current = true;
    act.readFile(file).then((blob) => {
      if (!current) return;
      // Pliki innych osób tylko pobieramy. Otwarte wprost mogłyby działać jako część tej strony.
      made = URL.createObjectURL(photo ? blob : new Blob([blob], { type: 'application/octet-stream' }));
      setUrl(made);
    }, (problem) => { console.error(problem); if (current) setError(explain(problem)); });
    return () => { current = false; if (made) URL.revokeObjectURL(made); };
  }, [file.id]);
  return (
    <Sheet title={file.name} onClose={onClose}>
      {photo && <img class="photo" src={url ?? file.thumb} alt={file.name} />}
      <p class="soft">{sizeOf(file.size)}, dodaje {nameOf(file.by)}</p>
      {error ? <p class="error" role="alert">{error}</p> : url ? <a class="button go" href={url} download={file.name}>Pobierz</a> : <p class="soft" role="status">Wczytuję…</p>}
      {sure
        ? <><p>Plik zniknie u wszystkich. Tego nie można cofnąć.</p><button class="danger" onClick={() => { run(act.deleteFile(file)); onClose(); }}>Tak, usuń plik</button></>
        : <button class="danger" onClick={() => setSure(true)}>Usuń plik</button>}
    </Sheet>
  );
}

// Zawartość zakładki ze zdjęciami i plikami.
export function Files({ tab }) {
  const { files, act, me } = useContext(FilesContext);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const input = useRef();
  if (!files) return <p class="soft">Załączniki są jeszcze wyłączone. Organizator musi zaktualizować reguły bazy.</p>;
  const mine = files.filter((f) => f.tab === tab.id);
  const shown = mine.find((f) => f.id === open);
  const send = async (event) => {
    const chosen = [...event.currentTarget.files];
    event.currentTarget.value = '';
    setError('');
    try {
      for (const [index, file] of chosen.entries()) {
        const step = (part) => setProgress(Math.round((index + part) / chosen.length * 100));
        step(0);
        const { blob, ...meta } = await prepare(file);
        await act.addFile(blob, { ...meta, tab: tab.id, item: '', by: me }, step);
      }
    } catch (problem) { console.error(problem); setError(explain(problem)); }
    setProgress(null);
  };
  return (
    <div class="stack" style="gap: 12px">
      {mine.length > 0 && <ul class="files">{mine.map((file) => (
        <li key={file.id}><button onClick={() => setOpen(file.id)}>
          {/^data:image\/jpeg;base64,/.test(file.thumb) ? <img src={file.thumb} alt="" /> : <span class="sheet" aria-hidden="true">{/\.(\w{1,4})$/.exec(file.name)?.[1].toUpperCase() ?? 'PLIK'}</span>}
          <span class="name">{file.name}</span>
        </button></li>))}
      </ul>}
      {error && <p class="error" role="alert">{error}</p>}
      {mine.length === 0 && <p class="soft">Album jest pusty. Dodaj pierwsze zdjęcie lub plik.</p>}
      <input ref={input} type="file" multiple hidden aria-label="Wybierz pliki" onChange={send} />
      <button class="go" disabled={progress !== null} onClick={() => input.current.click()}>{progress === null ? 'Dodaj zdjęcie lub plik' : `Wysyłam ${progress}%`}</button>
      <p class="soft">Do 5 MB na plik. Duże zdjęcia zmniejszą się same.</p>
      {shown && <Viewer file={shown} onClose={() => setOpen(null)} />}
    </div>
  );
}
