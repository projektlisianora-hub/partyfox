import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

// To nie są sekrety: konfiguracja aplikacji webowej jest jawna,
// a dostępu do danych pilnują reguły w firestore.rules.
const app = initializeApp({
  apiKey: 'AIzaSyC0PtFAC1VB1NvKQWIuOs0qVvJX_MxzwMY',
  authDomain: 'partyfox-afb77.firebaseapp.com',
  projectId: 'partyfox-afb77',
  storageBucket: 'partyfox-afb77.firebasestorage.app',
  messagingSenderId: '1018978892833',
  appId: '1:1018978892833:web:cb9dd89fccce1fcc187760'
});

const auth = getAuth(app);

// Kopia w przeglądarce: zmiany wpisane bez zasięgu wyślą się po jego powrocie.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

// Testy w przeglądarce: npm run dev:emulator
if (import.meta.env.VITE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

// Ciche logowanie bez konta. Zwraca stały identyfikator tej przeglądarki.
export function signIn() {
  return new Promise((resolve, reject) => {
    const stop = onAuthStateChanged(auth, (user) => {
      stop();
      if (user) resolve(user.uid);
      else signInAnonymously(auth).then((result) => resolve(result.user.uid), reject);
    }, reject);
  });
}
