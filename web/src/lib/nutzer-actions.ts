"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { basisPrisma } from "@/lib/datenbank";
import { istAdmin } from "@/lib/konto";
import { ADMIN_KONTO, passwortHashen } from "@/lib/anmeldung";
import { sitzungSetzen } from "@/lib/sitzung";
import { anmeldenameVergeben, NUTZER_PASSWORT_MINDESTLAENGE, nutzerKonto } from "@/lib/nutzer";
import {
  helferEmailPruefen,
  kontoZuResetToken,
  resetLinkAnfordern,
  emailGeaendertHinweisSenden,
  helferMailBereit,
  helferZuEmailToken,
  resetTokenHash,
  zugangsMailSenden,
  zuruecksetzenHinweisSenden,
} from "@/lib/helfer-mail";
import { besucherAdresse } from "@/lib/demo";
import { passwortRegelnPruefen } from "@/lib/passwort-regeln";
import type { PasswortAendernState } from "@/lib/passwort-actions";

// Server-Aktionen rund um die Helfer-Zugänge (siehe lib/nutzer.ts). Anlegen,
// Zurücksetzen, Sperren und Entfernen darf nur der Admin - jede Aktion prüft
// das selbst, weil der Browser Server-Aktionen direkt aufrufen kann,
// unabhängig davon, welche Knöpfe eine Seite anzeigt.

const VERWALTUNG_PFAD = "/einstellungen/helfer";

async function nurAdmin() {
  if (!(await istAdmin())) {
    throw new Error("Nur der Admin darf Helfer verwalten.");
  }
}

function stufeAusFormular(formData: FormData): "SCHREIBEN" | "LESEN" {
  return formData.get("stufe")?.toString() === "LESEN" ? "LESEN" : "SCHREIBEN";
}

function startpasswortPruefen(passwort: string): string | null {
  if (passwort.length < NUTZER_PASSWORT_MINDESTLAENGE) {
    return `Das Startpasswort braucht mindestens ${NUTZER_PASSWORT_MINDESTLAENGE} Zeichen.`;
  }
  return null;
}

// `erfolg` zeigt dem Admin Name und Startpasswort noch einmal zum Weitergeben,
// `mail` ob die Mail an den Helfer rausging (null: keine verschickt).
export type HelferFormularState = {
  error: string | null;
  erfolg?: { name: string; passwort: string; mail: { an: string; fehler: string | null } | null };
};

export async function helferAnlegen(
  _vorherigerZustand: HelferFormularState,
  formData: FormData,
): Promise<HelferFormularState> {
  await nurAdmin();
  const name = (formData.get("name") ?? "").toString().trim();
  const passwort = (formData.get("passwort") ?? "").toString().trim();

  if (name.length < 2 || name.length > 40) return { error: "Bitte einen Namen mit 2 bis 40 Zeichen eingeben." };
  if (/[\s.]/.test(name)) return { error: "Der Name darf keine Leerzeichen und keine Punkte enthalten." };
  const passwortFehler = startpasswortPruefen(passwort);
  if (passwortFehler) return { error: passwortFehler };
  const emailErgebnis = helferEmailPruefen((formData.get("email") ?? "").toString());
  if ("fehler" in emailErgebnis) return { error: emailErgebnis.fehler };
  const { email } = emailErgebnis;
  if (await anmeldenameVergeben(name)) return { error: "Dieser Name ist schon vergeben." };

  let neu;
  try {
    neu = await basisPrisma.nutzer.create({
      data: {
        name,
        nameKlein: name.toLowerCase(),
        passwortHash: passwortHashen(passwort),
        stufe: stufeAusFormular(formData),
        passwortAendern: true,
        email,
      },
    });
  } catch {
    // Eindeutigkeit verletzt: im selben Moment doppelt abgeschickt.
    return { error: "Dieser Name ist schon vergeben." };
  }
  revalidatePath(VERWALTUNG_PFAD);
  const mail =
    email && formData.get("mailSenden") === "ja"
      ? { an: email, ...(await zugangsMailSenden({ id: neu.id, name, email, emailBestaetigtAm: null })) }
      : null;
  return { error: null, erfolg: { name, passwort, mail } };
}

// Neues Startpasswort: das alte gilt sofort nicht mehr, der Helfer wird auf
// allen Geräten abgemeldet und muss beim nächsten Anmelden ein eigenes
// Passwort vergeben.
export async function helferPasswortZuruecksetzen(
  nutzerId: string,
  _vorherigerZustand: HelferFormularState,
  formData: FormData,
): Promise<HelferFormularState> {
  await nurAdmin();
  const passwort = (formData.get("passwort") ?? "").toString().trim();
  const passwortFehler = startpasswortPruefen(passwort);
  if (passwortFehler) return { error: passwortFehler };

  // Ein offener "Passwort vergessen"-Link gilt danach nicht mehr.
  const nutzer = await basisPrisma.nutzer.update({
    where: { id: nutzerId },
    data: {
      passwortHash: passwortHashen(passwort),
      passwortAendern: true,
      sitzungenGueltigAb: new Date(),
      resetTokenHash: null,
      resetGueltigBis: null,
    },
  });
  revalidatePath(VERWALTUNG_PFAD);
  const mail =
    nutzer.email && formData.get("mailSenden") === "ja"
      ? { an: nutzer.email, ...(await zuruecksetzenHinweisSenden({ name: nutzer.name, email: nutzer.email })) }
      : null;
  return { error: null, erfolg: { name: nutzer.name, passwort, mail } };
}

// --- E-Mail-Adresse eines Helfers -------------------------------------------

export type HelferEmailState = { error: string | null; meldung?: string };

export async function helferEmailSpeichern(
  nutzerId: string,
  _vorherigerZustand: HelferEmailState,
  formData: FormData,
): Promise<HelferEmailState> {
  await nurAdmin();
  const ergebnis = helferEmailPruefen((formData.get("email") ?? "").toString());
  if ("fehler" in ergebnis) return { error: ergebnis.fehler };
  const vorher = await basisPrisma.nutzer.findUnique({ where: { id: nutzerId } });
  if (!vorher) return { error: "Diesen Helfer gibt es nicht mehr." };
  if ((vorher.email ?? "").toLowerCase() === (ergebnis.email ?? "").toLowerCase()) {
    return { error: null, meldung: "Unverändert." };
  }
  // Neue Adresse gilt erst nach Bestätigung durch den Helfer. Offene Links
  // (Passwort vergessen, Bestätigung der alten Adresse) gelten nicht mehr.
  const nutzer = await basisPrisma.nutzer.update({
    where: { id: nutzerId },
    data: {
      email: ergebnis.email,
      emailBestaetigtAm: null,
      emailTokenHash: null,
      emailTokenGueltigBis: null,
      resetTokenHash: null,
      resetGueltigBis: null,
    },
  });
  revalidatePath(VERWALTUNG_PFAD);
  if (vorher.email && vorher.emailBestaetigtAm) {
    await emailGeaendertHinweisSenden({ name: vorher.name, email: vorher.email });
  }
  if (!nutzer.email) return { error: null, meldung: "Adresse entfernt." };
  if (!(await helferMailBereit())) {
    return { error: null, meldung: "Gespeichert. Bestätigen kann der Helfer, sobald der E-Mail-Versand eingerichtet ist." };
  }
  const { fehler } = await zugangsMailSenden({ ...nutzer, email: nutzer.email });
  if (fehler) return { error: `Gespeichert, aber die Bestätigungsmail ging nicht raus: ${fehler}.` };
  return { error: null, meldung: `Gespeichert. ${nutzer.name} bekommt einen Link zum Bestätigen.` };
}

// Link zur App (noch einmal) schicken, z.B. wenn die erste Mail nicht ankam.
export async function helferZugangsMailSenden(nutzerId: string): Promise<HelferEmailState> {
  await nurAdmin();
  const nutzer = await basisPrisma.nutzer.findUnique({ where: { id: nutzerId } });
  if (!nutzer?.email) return { error: "Für diesen Helfer ist keine E-Mail-Adresse hinterlegt." };
  const { fehler } = await zugangsMailSenden({ ...nutzer, email: nutzer.email });
  if (fehler) return { error: `Mail ging nicht raus: ${fehler}.` };
  return { error: null, meldung: `Link an ${nutzer.email} geschickt.` };
}

export async function helferStufeSetzen(nutzerId: string, stufe: "SCHREIBEN" | "LESEN") {
  await nurAdmin();
  await basisPrisma.nutzer.update({ where: { id: nutzerId }, data: { stufe: stufe === "LESEN" ? "LESEN" : "SCHREIBEN" } });
  revalidatePath(VERWALTUNG_PFAD);
}

// Sperren meldet sofort auf allen Geräten ab. Entsperren lässt ihn mit seinem
// bisherigen Passwort wieder hinein.
export async function helferAktivSetzen(nutzerId: string, aktiv: boolean) {
  await nurAdmin();
  await basisPrisma.nutzer.update({
    where: { id: nutzerId },
    data: aktiv ? { aktiv: true } : { aktiv: false, sitzungenGueltigAb: new Date() },
  });
  revalidatePath(VERWALTUNG_PFAD);
}

// Entfernt nur den Zugang. Was der Helfer eingetragen hat, bleibt.
export async function helferEntfernen(nutzerId: string) {
  await nurAdmin();
  await basisPrisma.nutzer.deleteMany({ where: { id: nutzerId } });
  revalidatePath(VERWALTUNG_PFAD);
}

// --- Passwort vergessen (ohne Anmeldung) -------------------------------------

export type PasswortVergessenState = { error: string | null; gesendet?: boolean };

// Höchstens so viele Anfragen je Internetadresse in 15 Minuten. Bremst Bots,
// die viele Namen durchprobieren oder Mails auslösen wollen. Nur im
// Arbeitsspeicher, ein Neustart setzt es zurück.
const ANFRAGEN_JE_ADRESSE = 5;
const ANFRAGEN_FENSTER_MS = 15 * 60 * 1000;
const anfragen = new Map<string, number[]>();

function anfrageErlaubt(adresse: string): boolean {
  const jetzt = Date.now();
  if (anfragen.size > 1000) anfragen.clear();
  const zeiten = (anfragen.get(adresse) ?? []).filter((zeit) => jetzt - zeit < ANFRAGEN_FENSTER_MS);
  if (zeiten.length >= ANFRAGEN_JE_ADRESSE) {
    anfragen.set(adresse, zeiten);
    return false;
  }
  zeiten.push(jetzt);
  anfragen.set(adresse, zeiten);
  return true;
}

// Antwortet immer gleich und gleich schnell, ob es den Namen gibt oder nicht:
// Nachschlagen und Mailversand laufen erst nach der Antwort (after). Sonst
// verriete die längere Wartezeit, dass hier ein Helfer mit Adresse existiert.
// Auch zu viele Anfragen bekommen dieselbe Antwort, nur ohne Mail.
export async function passwortVergessenAnfordern(
  _vorherigerZustand: PasswortVergessenState,
  formData: FormData,
): Promise<PasswortVergessenState> {
  const benutzername = (formData.get("benutzername") ?? "").toString().slice(0, 100);
  if (!benutzername.trim()) return { error: "Bitte deinen Benutzernamen eingeben." };
  if (anfrageErlaubt(besucherAdresse(await headers()))) {
    after(() =>
      resetLinkAnfordern(benutzername).catch(() => console.error("Passwort vergessen: Anfrage konnte nicht bearbeitet werden.")),
    );
  }
  return { error: null, gesendet: true };
}

export async function passwortPerLinkSetzen(
  token: string,
  _vorherigerZustand: PasswortAendernState,
  formData: FormData,
): Promise<PasswortAendernState> {
  const ungueltig = { error: "Der Link ist abgelaufen oder wurde schon benutzt. Fordere einen neuen an." };
  const konto = await kontoZuResetToken(token);
  if (!konto) return ungueltig;

  const neu = (formData.get("passwort") ?? "").toString();
  const wiederholung = (formData.get("passwortWiederholung") ?? "").toString();
  const regelFehler = passwortRegelnPruefen(neu, konto.name);
  if (regelFehler) return { error: regelFehler };
  if (neu !== wiederholung) return { error: "Die beiden Passwörter stimmen nicht überein." };

  // Link verbrauchen, alle Geräte abmelden, dieses gleich anmelden. Die
  // Bedingung auf den Link sorgt dafür, dass er auch bei zwei gleichzeitigen
  // Klicks nur einmal wirkt.
  const jetzt = new Date();
  const passwortHash = passwortHashen(neu);
  const linkGilt = { resetTokenHash: resetTokenHash(token), resetGueltigBis: { gt: jetzt } };
  const verbraucht = { resetTokenHash: null, resetGueltigBis: null };
  if (konto.art === "admin") {
    const { count } = await basisPrisma.hauptzugang.updateMany({
      where: { id: "standard", ...linkGilt },
      data: { passwortHash, passwortGeaendertAm: jetzt, sitzungenGueltigAb: jetzt, ...verbraucht },
    });
    if (count === 0) return ungueltig;
    await sitzungSetzen(ADMIN_KONTO);
  } else {
    const { count } = await basisPrisma.nutzer.updateMany({
      where: { id: konto.id, aktiv: true, ...linkGilt },
      data: { passwortHash, passwortAendern: false, sitzungenGueltigAb: jetzt, letzteAnmeldung: jetzt, ...verbraucht },
    });
    if (count === 0) return ungueltig;
    await sitzungSetzen(nutzerKonto(konto.id));
  }
  redirect("/");
}

// --- Adresse bestätigen (Link aus der Mail, ohne Anmeldung) ------------------

export type EmailBestaetigenState = { error: string | null; bestaetigt?: boolean };

export async function helferEmailBestaetigen(token: string): Promise<EmailBestaetigenState> {
  const helfer = await helferZuEmailToken(token);
  if (!helfer) return { error: "Der Link ist abgelaufen oder wurde schon benutzt." };
  const { count } = await basisPrisma.nutzer.updateMany({
    where: { id: helfer.id, email: helfer.email, emailTokenHash: resetTokenHash(token) },
    data: { emailBestaetigtAm: new Date(), emailTokenHash: null, emailTokenGueltigBis: null },
  });
  if (count === 0) return { error: "Der Link ist abgelaufen oder wurde schon benutzt." };
  return { error: null, bestaetigt: true };
}
