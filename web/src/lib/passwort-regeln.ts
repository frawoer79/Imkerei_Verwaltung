// Mindestanforderungen an ein selbst gewähltes Passwort, gleich für alle
// Konten (Admin, Helfer, Tester). Bewusst keine Pflicht zu Sonderzeichen oder
// Ziffern: Länge schützt besser, und lange Sätze lassen sich gut merken.
// Stattdessen fallen die Passwörter weg, die Angreifer zuerst durchprobieren.

export const PASSWORT_MINDESTLAENGE = 8;
// Obergrenze, damit niemand mit riesigen Eingaben den Server beim Prüfen
// (scrypt) beschäftigt.
export const PASSWORT_HOECHSTLAENGE = 128;

const HAEUFIGE = new Set([
  "passwort",
  "passwort1",
  "passwort123",
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "87654321",
  "qwertz123",
  "qwertzui",
  "qwertyui",
  "qwerty123",
  "asdfghjk",
  "hallo123",
  "hallo1234",
  "geheim123",
  "iloveyou",
  "imkerei",
  "imkerei1",
  "imkerei123",
  "bienen123",
  "honig123",
  "honigbiene",
  "sommer2026",
  "winter2026",
]);

// Liefert eine Fehlermeldung oder null, wenn das Passwort taugt.
export function passwortRegelnPruefen(passwort: string, benutzername?: string): string | null {
  if (passwort.length < PASSWORT_MINDESTLAENGE) {
    return `Das Passwort braucht mindestens ${PASSWORT_MINDESTLAENGE} Zeichen.`;
  }
  if (passwort.length > PASSWORT_HOECHSTLAENGE) {
    return `Das Passwort darf höchstens ${PASSWORT_HOECHSTLAENGE} Zeichen haben.`;
  }
  const klein = passwort.toLowerCase();
  const name = benutzername?.trim().toLowerCase();
  if (name && klein.includes(name)) return "Das Passwort darf den Benutzernamen nicht enthalten.";
  if (HAEUFIGE.has(klein) || /^(.)\1+$/.test(passwort)) {
    return "Dieses Passwort ist zu leicht zu erraten. Bitte ein anderes wählen.";
  }
  return null;
}

export const PASSWORT_HINWEIS = `Mindestens ${PASSWORT_MINDESTLAENGE} Zeichen, nicht dein Benutzername. Ein kurzer Satz lässt sich gut merken.`;
