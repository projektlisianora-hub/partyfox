import { toInput } from './lib.jsx';
import { findCity } from './weather.js';

export function PartyFields({ party }) {
  return (
    <>
      <label>Nazwa imprezy<input name="name" required maxLength="80" defaultValue={party?.name} /></label>
      <label>Data i godzina<input name="startsAt" type="datetime-local" defaultValue={toInput(party?.startsAt?.toDate())} /></label>
      <label>Miejscowość<input name="city" maxLength="80" defaultValue={party?.city} /><small>Według niej pokażemy pogodę.</small></label>
      <label>Adres<input name="place" maxLength="200" autocomplete="off" defaultValue={party?.place} /></label>
      <label>Wiadomość dla gości<textarea name="note" rows="3" maxLength="1000" defaultValue={party?.note} /></label>
    </>
  );
}

// Pola formularza jako dane imprezy. Bez pogody też można zapisać, więc jej błąd nie przerywa.
export async function readParty({ name, startsAt, city, place, note }, before) {
  const clean = { name: name.trim(), startsAt: startsAt ? new Date(startsAt) : null, city: city.trim(), place: place.trim(), note: note.trim() };
  if (!clean.name) throw new Error('Wpisz nazwę imprezy.');
  if (before && before.city === clean.city && before.lat != null) return clean;
  const spot = clean.city ? await findCity(clean.city).catch(() => null) : null;
  return { ...clean, lat: spot?.lat ?? null, lon: spot?.lon ?? null };
}
