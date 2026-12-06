import { basisPrisma } from "@/lib/datenbank";
import {
  anmeldungGesperrt,
  erfolgreicheAnmeldungVermerken,
  fehlversuchVermerken,
  passwortPasstZuHash,
} from "@/lib/anmeldung";
import { hauptzugangPruefen } from "@/lib/hauptzugang";
import type { Konto } from "@/lib/konto";

// Bestätigt das bisherige Passwort des angemeldeten Kontos, bevor etwas
// Heikles geändert wird (Passwort, Konto-E-Mail, Zugang zum Mailserver).
// Fehlversuche zählen in dieselbe Sperre wie das Anmelden: 5 falsche, dann
// 5 Minuten Pause. Sonst ließe sich das Passwort hier ohne Sperre
// durchprobieren, etwa an einem offen liegenden Gerät.
// Bewusst keine "use server"-Datei, der Browser darf das nicht direkt rufen.

function sperrMeldung(sekunden: number): string {
  const minuten = Math.ceil(sekunden / 60);
  return `Zu viele Fehlversuche. Bitte in ${minuten} ${minuten === 1 ? "Minute" : "Minuten"} erneut versuchen.`;
}

export async function bisherigesPasswortPruefen(konto: Konto, passwort: string): Promise<string | null> {
  const benutzername = konto.name;
  const gesperrt = anmeldungGesperrt(benutzername);
  if (gesperrt !== null) return sperrMeldung(gesperrt);

  let richtig = false;
  if (konto.art === "admin") {
    richtig = await hauptzugangPruefen(benutzername, passwort);
  } else if (konto.art === "nutzer") {
    const nutzer = await basisPrisma.nutzer.findUnique({ where: { id: konto.nutzerId }, select: { passwortHash: true } });
    richtig = nutzer !== null && passwortPasstZuHash(passwort, nutzer.passwortHash);
  } else {
    const testzugang = await basisPrisma.testzugang.findUnique({
      where: { id: konto.testzugangId },
      select: { passwortHash: true },
    });
    richtig = Boolean(testzugang?.passwortHash && passwortPasstZuHash(passwort, testzugang.passwortHash));
  }

  if (!richtig) {
    fehlversuchVermerken(benutzername);
    const jetztGesperrt = anmeldungGesperrt(benutzername);
    return jetztGesperrt !== null ? sperrMeldung(jetztGesperrt) : "Das bisherige Passwort stimmt nicht.";
  }
  erfolgreicheAnmeldungVermerken(benutzername);
  return null;
}
