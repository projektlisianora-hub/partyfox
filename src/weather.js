// Pogoda z Open-Meteo: darmowa, bez klucza, do użytku niekomercyjnego. Wysyłamy tylko miejscowość.
const DAY = 86400000;

export async function findCity(city) {
  const url = 'https://geocoding-api.open-meteo.com/v1/search?count=1&language=pl&name=' + encodeURIComponent(city);
  const { results } = await (await fetch(url)).json();
  return results?.[0] ? { lat: results[0].latitude, lon: results[0].longitude } : null;
}

const SKY = [[0, 'bezchmurnie'], [2, 'małe zachmurzenie'], [3, 'pochmurno'], [48, 'mgła'], [57, 'mżawka'], [67, 'deszcz'], [77, 'śnieg'], [82, 'przelotny deszcz'], [86, 'przelotny śnieg'], [99, 'burza']];
export const describeSky = (code) => SKY.find(([max]) => code <= max)?.[1] ?? '';

// Prognoza sięga 16 dni naprzód.
export async function getForecast(lat, lon, date) {
  const ahead = (date - Date.now()) / DAY;
  if (ahead > 15) return { soon: true };
  if (ahead < -1) return null;
  const time = Math.floor(date.getTime() / 1000 / 3600) * 3600;
  const day = date.toISOString().slice(0, 10); // godziny z API są w UTC
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,weather_code&timeformat=unixtime&start_date=${day}&end_date=${day}`;
  const { hourly } = await (await fetch(url)).json();
  const i = hourly ? hourly.time.indexOf(time) : -1;
  if (i < 0 || hourly.temperature_2m[i] === null) return null;
  const temperature = Math.round(hourly.temperature_2m[i]) || 0;
  return { text: `${String(temperature).replace('-', '−')}°C, ${describeSky(hourly.weather_code[i])}` };
}
