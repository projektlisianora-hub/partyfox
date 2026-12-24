# Partyfox

Wspólne planowanie małych imprez (do 20 osób), bez zakładania kont.

Strona: https://projektlisianora-hub.github.io/partyfox/

## Jak to działa

- **Link gościa** `#<impreza>`: identyfikator jest losowy i nie da się go wylistować. Kto zna link, widzi nazwę i datę. Resztę zobaczy po podaniu nicku i hasła, które ustala organizator. Hasło sprawdzają reguły bazy.
- **Link organizatora** `#<impreza>.<klucz>`: daje prawo zmiany danych imprezy i zakładek. Służy też do odzyskania dostępu na innym urządzeniu, więc nie należy go wysyłać gościom.
- Zawartość zakładek mogą zmieniać wszyscy, którzy dołączyli.
- Limitu 20 osób pilnuje dopisywanie gości do listy. Dołączenie przez link go nie blokuje.

| Plik | Zawartość |
| --- | --- |
| `src/firebase.js` | połączenie z bazą i ciche logowanie |
| `src/party.js` | imprezy, dołączanie, zakładki, wpisy, nasłuch na żywo |
| `src/costs.js` | ceny, rozliczenie zakupów i koszt przejazdu |
| `src/weather.js` | pogoda z Open-Meteo (tylko do użytku niekomercyjnego) |
| `src/main.jsx`, `src/Party.jsx`, `src/tabs.jsx`, `src/budget.jsx` | ekrany: zaproszenie, impreza, zakładki |
| `src/files.jsx` | załączniki: zdjęcia zmniejszane w przeglądarce, pliki do 5 MB, zapis w kawałkach w Firestore |
| `src/art.jsx`, `src/style.css` | lis i wygląd |
| `firestore.rules` | reguły dostępu, wklejane w konsoli Firebase |

Konfiguracja w `src/firebase.js` jest jawna z założenia. Danych pilnują reguły.

## Praca nad kodem

`npm run dev:emulator` uruchamia aplikację z lokalną bazą. Każda zmiana na gałęzi `main` publikuje stronę. Zmiany w `firestore.rules` trzeba wkleić ręcznie w konsoli Firebase.

## Testy

Wymagają Node 22 i Javy 21. Działają na lokalnym emulatorze, nie na prawdziwej bazie.

```
npm install
npm test
```
