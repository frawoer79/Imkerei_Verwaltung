import { createHash, randomBytes } from "crypto";
import { headers } from "next/headers";
import { basisPrisma } from "@/lib/datenbank";
import { mailBereit, mailFehlerKurz, mailKonfigLaden, mailSenden } from "@/lib/mail";
import { hauptBenutzername, istAdminBenutzername } from "@/lib/hauptzugang";

// Mails an Helfer: Link zur App beim Anlegen, Hinweis nach dem Zurücksetzen
// durch den Admin und der Link bei "Passwort vergessen" (den bekommt auch der
// Admin selbst, an seine bestätigte Konto-E-Mail). Bewusst nie ein
// Passwort in der Mail, das Startpasswort gibt der Admin auf anderem Weg
// weiter. Versendet wird über den Zugang unter Einstellungen -> E-Mail-Versand
// (lib/mail.ts), immer der des Hauptzugangs: Helfer arbeiten an seinen Daten.

// "Passwort vergessen"-Link: eine Stunde gültig, frühestens alle zwei
// Minuten ein neuer, damit niemand per Knopf Mails auf fremde Postfächer regnen
// lässt.
export const RESET_GUELTIG_MINUTEN = 60;
const RESET_PAUSE_MS = 2 * 60 * 1000;

export const PASSWORT_VERGESSEN_PFAD = "/passwort-vergessen";

export function helferMailBereit(): Promise<boolean> {
  return mailBereit(basisPrisma);
}

// Einfache Prüfung wie in lib/mail.ts. Leer ist erlaubt (keine Adresse).
export function helferEmailPruefen(eingabe: string): { email: string | null } | { fehler: string } {
  const email = eingabe.trim();
  if (email === "") return { email: null };
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { fehler: `„${email}“ ist keine gültige E-Mail-Adresse.` };
  }
  return { email };
}

// Adresse der App, wie der Browser sie gerade aufgerufen hat. Vertrauenswürdig,
// weil davor Coolify bzw. Caddy nur Anfragen an die eingetragene Domain
// durchlassen.
export async function appAdresse(): Promise<string> {
  const kopfzeilen = await headers();
  const gastgeber = kopfzeilen.get("host") ?? "localhost";
  const protokoll = kopfzeilen.get("x-forwarded-proto") ?? "https";
  return `${protokoll}://${gastgeber}`;
}

// Name aus Einstellungen -> Bienenhalter, damit der Helfer weiß, von wem die
// Mail kommt.
async function absenderName(): Promise<string | null> {
  const betrieb = await basisPrisma.betrieb.findUnique({ where: { id: "standard" }, select: { halterName: true } });
  return betrieb?.halterName.trim() || null;
}

// Versendet eine Mail und meldet einen verständlichen Fehler zurück statt zu
// werfen. Der Aufrufer entscheidet, ob er ihn anzeigt.
export async function senden(an: string, betreff: string, text: string): Promise<{ fehler: string | null }> {
  const konfig = await mailKonfigLaden(basisPrisma);
  if (!konfig?.getestetAm || !konfig.passwortLesbar) {
    return { fehler: "E-Mail-Versand ist nicht eingerichtet." };
  }
  try {
    await mailSenden(konfig, { an: [an], absenderName: (await absenderName()) ?? undefined, betreff, text });
    return { fehler: null };
  } catch (fehler) {
    return { fehler: mailFehlerKurz(fehler) };
  }
}

export function abschluss(): string {
  return "Diese Mail kommt automatisch aus der Imkereiverwaltung.";
}

// Bestätigungslink für die Adresse eines Helfers: 7 Tage gültig, einmal.
// Erst danach gehen "Passwort vergessen"-Links dorthin. So kann niemand (auch
// kein Tippfehler) eine fremde Adresse zum Rettungsweg eines Zugangs machen.
export const EMAIL_BESTAETIGEN_PFAD = "/email-bestaetigen";
const EMAIL_TOKEN_GUELTIG_TAGE = 7;

async function emailBestaetigungsLink(nutzerId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await basisPrisma.nutzer.update({
    where: { id: nutzerId },
    data: {
      emailTokenHash: resetTokenHash(token),
      emailTokenGueltigBis: new Date(Date.now() + EMAIL_TOKEN_GUELTIG_TAGE * 24 * 60 * 60 * 1000),
    },
  });
  return `${await appAdresse()}${EMAIL_BESTAETIGEN_PFAD}/${token}`;
}

// Link zur App. Ist die Adresse noch nicht bestätigt, steht der
// Bestätigungslink mit drin.
export async function zugangsMailSenden(helfer: {
  id: string;
  name: string;
  email: string;
  emailBestaetigtAm: Date | null;
}): Promise<{ fehler: string | null }> {
  const adresse = await appAdresse();
  const von = (await absenderName()) ?? "Dein Imker";
  const bestaetigen = helfer.emailBestaetigtAm
    ? []
    : [
        "Bitte bestätige zuerst diese E-Mail-Adresse. Erst dann kannst du dir ein neues Passwort schicken lassen:",
        "",
        await emailBestaetigungsLink(helfer.id),
        "",
        `Der Link gilt ${EMAIL_TOKEN_GUELTIG_TAGE} Tage.`,
        "",
      ];
  const text = [
    `Hallo ${helfer.name},`,
    "",
    `${von} hat dir einen Zugang zur Imkereiverwaltung eingerichtet.`,
    "",
    ...bestaetigen,
    `Adresse: ${adresse}/login`,
    `Benutzername: ${helfer.name}`,
    "",
    `Das Startpasswort bekommst du von ${von} auf anderem Weg. Beim ersten Anmelden vergibst du ein eigenes Passwort.`,
    "",
    "Tipp fürs Handy: Seite öffnen und zum Home-Bildschirm hinzufügen. Dann startet sie wie eine App.",
    "",
    `Passwort vergessen? Auf der Anmeldeseite unter „Passwort vergessen“ bekommst du einen Link an diese Adresse.`,
    "",
    abschluss(),
  ].join("\n");
  return senden(helfer.email, "Dein Zugang zur Imkereiverwaltung", text);
}

// Hinweis an die bisherige, bestätigte Adresse, wenn der Admin sie ändert.
export async function emailGeaendertHinweisSenden(helfer: { name: string; email: string }): Promise<void> {
  const text = [
    `Hallo ${helfer.name},`,
    "",
    "die E-Mail-Adresse deines Zugangs zur Imkereiverwaltung wurde geändert. Links bei „Passwort vergessen“ gehen nicht mehr an diese Adresse.",
    "",
    "Hast du das nicht veranlasst, sprich bitte mit dem Admin.",
    "",
    abschluss(),
  ].join("\n");
  const { fehler } = await senden(helfer.email, "Deine E-Mail-Adresse wurde geändert", text);
  if (fehler) console.error(`Hinweis an die bisherige Adresse eines Helfers ging nicht raus: ${fehler}`);
}

// Zum Bestätigungslink den Helfer finden, solange der Link gilt.
export async function helferZuEmailToken(token: string) {
  if (!token) return null;
  const helfer = await basisPrisma.nutzer.findUnique({ where: { emailTokenHash: resetTokenHash(token) } });
  if (!helfer?.email || !helfer.emailTokenGueltigBis || helfer.emailTokenGueltigBis < new Date()) return null;
  return helfer;
}

export async function zuruecksetzenHinweisSenden(helfer: { name: string; email: string }): Promise<{ fehler: string | null }> {
  const adresse = await appAdresse();
  const von = (await absenderName()) ?? "Dein Imker";
  const text = [
    `Hallo ${helfer.name},`,
    "",
    "dein Passwort für die Imkereiverwaltung wurde zurückgesetzt. Du bist auf allen Geräten abgemeldet.",
    "",
    `Das neue Startpasswort bekommst du von ${von} auf anderem Weg. Beim nächsten Anmelden vergibst du wieder ein eigenes Passwort.`,
    "",
    `Adresse: ${adresse}/login`,
    `Benutzername: ${helfer.name}`,
    "",
    abschluss(),
  ].join("\n");
  return senden(helfer.email, "Dein Passwort wurde zurückgesetzt", text);
}

export function resetTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Text der Mail mit dem Link, gleich für Admin und Helfer.
async function resetMailText(name: string, token: string): Promise<string> {
  const adresse = await appAdresse();
  return [
    `Hallo ${name},`,
    "",
    "für deinen Zugang zur Imkereiverwaltung wurde ein neues Passwort angefordert. Über diesen Link vergibst du es:",
    "",
    `${adresse}${PASSWORT_VERGESSEN_PFAD}/${token}`,
    "",
    `Der Link gilt ${RESET_GUELTIG_MINUTEN} Minuten und nur einmal.`,
    "Hast du nichts angefordert, ignoriere diese Mail. Dein bisheriges Passwort bleibt dann gültig.",
    "",
    abschluss(),
  ].join("\n");
}

function zuFrueh(angefordertAm: Date | null): boolean {
  return angefordertAm !== null && Date.now() - angefordertAm.getTime() < RESET_PAUSE_MS;
}

// "Passwort vergessen": Gibt es zum Namen einen aktiven Helfer mit Adresse,
// bekommt er einen Link, aber nur an eine bestätigte Adresse. Der Admin
// bekommt ihn an seine bestätigte Konto-E-Mail. Der Aufrufer zeigt in jedem Fall dieselbe
// Meldung, damit niemand ausprobieren kann, welche Namen es gibt. Tester haben
// keine Adresse, ihnen setzt der Admin das Passwort zurück.
export async function resetLinkAnfordern(benutzername: string): Promise<void> {
  const nameKlein = benutzername.trim().toLowerCase();
  if (!nameKlein) return;
  if (await istAdminBenutzername(benutzername)) return adminResetLinkAnfordern();

  const helfer = await basisPrisma.nutzer.findUnique({ where: { nameKlein } });
  if (!helfer?.aktiv || !helfer.email || !helfer.emailBestaetigtAm) return;
  if (zuFrueh(helfer.resetAngefordertAm)) return;
  if (!(await helferMailBereit())) return;

  const token = randomBytes(32).toString("base64url");
  const jetzt = new Date();
  await basisPrisma.nutzer.update({
    where: { id: helfer.id },
    data: {
      resetTokenHash: resetTokenHash(token),
      resetGueltigBis: new Date(jetzt.getTime() + RESET_GUELTIG_MINUTEN * 60 * 1000),
      resetAngefordertAm: jetzt,
    },
  });

  const { fehler } = await senden(helfer.email, "Neues Passwort für die Imkereiverwaltung", await resetMailText(helfer.name, token));
  if (fehler) console.error(`Passwort-vergessen-Mail an Helfer ${helfer.id} ging nicht raus: ${fehler}`);
}

// Nur an die bestätigte Konto-E-Mail (lib/konto-email.ts).
async function adminResetLinkAnfordern(): Promise<void> {
  const zugang = await basisPrisma.hauptzugang.findUnique({ where: { id: "standard" } });
  const email = zugang?.emailBestaetigtAm ? zugang.email : null;
  if (!email) {
    console.error("Passwort vergessen (Admin): keine bestätigte Konto-E-Mail, keine Mail verschickt.");
    return;
  }
  if (zuFrueh(zugang?.resetAngefordertAm ?? null)) return;
  if (!(await helferMailBereit())) {
    console.error("Passwort vergessen (Admin): E-Mail-Versand nicht eingerichtet, keine Mail verschickt.");
    return;
  }

  const token = randomBytes(32).toString("base64url");
  const jetzt = new Date();
  const daten = {
    resetTokenHash: resetTokenHash(token),
    resetGueltigBis: new Date(jetzt.getTime() + RESET_GUELTIG_MINUTEN * 60 * 1000),
    resetAngefordertAm: jetzt,
  };
  // Auf einer Instanz mit ANMELDUNG_PASSWORT gibt es die Zeile evtl. noch
  // nicht. Dann entsteht sie nur für den Link, ohne Passwort (das aus der
  // Umgebung gilt weiter, siehe hauptzugangPruefen).
  const name = await hauptBenutzername();
  await basisPrisma.hauptzugang.upsert({
    where: { id: "standard" },
    create: { id: "standard", benutzername: name, passwortHash: "", ...daten },
    update: daten,
  });

  const { fehler } = await senden(email, "Neues Passwort für die Imkereiverwaltung", await resetMailText(name, token));
  if (fehler) console.error(`Passwort-vergessen-Mail an den Admin ging nicht raus: ${fehler}`);
}

export type ResetKonto = { art: "admin"; name: string } | { art: "nutzer"; id: string; name: string };

// Zum Link aus der Mail das Konto finden, solange der Link gilt.
export async function kontoZuResetToken(token: string): Promise<ResetKonto | null> {
  if (!token) return null;
  const hash = resetTokenHash(token);
  const jetzt = new Date();
  const helfer = await basisPrisma.nutzer.findUnique({ where: { resetTokenHash: hash } });
  if (helfer) {
    if (!helfer.aktiv || !helfer.resetGueltigBis || helfer.resetGueltigBis < jetzt) return null;
    return { art: "nutzer", id: helfer.id, name: helfer.name };
  }
  const zugang = await basisPrisma.hauptzugang.findFirst({
    where: { id: "standard", resetTokenHash: hash, resetGueltigBis: { gt: jetzt } },
    select: { id: true },
  });
  return zugang ? { art: "admin", name: await hauptBenutzername() } : null;
}
