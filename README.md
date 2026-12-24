# Partyfox

Wspólne planowanie małych imprez (do 20 osób), bez zakładania kont.

Na razie jest tu warstwa danych: zapis, zmiany na żywo, reguły dostępu i podział kosztów. Interfejs powstanie po akceptacji wyglądu.

## Jak to działa

- **Link gościa** `#<impreza>`: identyfikator jest losowy i nie da się go wylistować. Kto zna link, widzi nazwę i datę. Resztę zobaczy po podaniu nicku i hasła, które ustala organizator. Hasło sprawdzają reguły bazy.
- **Link organizatora** `#<impreza>.<klucz>`: daje prawo zmiany danych imprezy i zakładek. Służy też do odzyskania dostępu na innym urządzeniu, więc nie należy go wysyłać gościom.
- Zawartość zakładek mogą zmieniać wszyscy, którzy dołączyli.
- Limitu 20 osób pilnuje dopisywanie gości do listy. Dołączenie przez link go nie blokuje.

| Plik | Zawartość |
| --- | --- |
| `src/firebase.js` | połączenie z bazą i ciche logowanie |
| `src/party.js` | imprezy, dołączanie, zakładki, wpisy, nasłuch na żywo |
| `src/costs.js` | ceny i podział kosztów |
| `firestore.rules` | reguły dostępu, wklejane w konsoli Firebase |

Konfiguracja w `src/firebase.js` jest jawna z założenia. Danych pilnują reguły.

## Testy

Wymagają Node 22 i Javy 21. Działają na lokalnym emulatorze, nie na prawdziwej bazie.

```
npm install
npm test
```
