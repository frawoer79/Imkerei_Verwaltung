import { basisPrisma } from "@/lib/datenbank";
import { istDemo } from "@/lib/demo";
import { entschluesseln } from "@/lib/geheim";

// Muss der Admin nach dem Anmelden erst E-Mail-Versand und Konto-E-Mail
// einrichten? Ja, solange eins davon fehlt: ohne beides gäbe es bei einem
// vergessenen Passwort nur noch den Weg über den Server. Nicht in der Demo.
// Eigene, schlanke Datei, weil proxy.ts sie bei jedem Aufruf braucht und den
// Mailversand selbst nicht laden soll.

export const KONTO_EMAIL_PFAD = "/einrichtung/email";

export async function emailPflichtOffen(): Promise<boolean> {
  if (istDemo()) return false;
  const [zugang, mail] = await Promise.all([
    basisPrisma.hauptzugang.findUnique({ where: { id: "standard" }, select: { email: true, emailBestaetigtAm: true } }),
    basisPrisma.mailEinstellung.findUnique({
      where: { id: "standard" },
      select: { getestetAm: true, passwortVerschluesselt: true },
    }),
  ]);
  const mailBereit = Boolean(
    mail?.getestetAm && (!mail.passwortVerschluesselt || entschluesseln(mail.passwortVerschluesselt) !== null),
  );
  return !mailBereit || !zugang?.email || !zugang.emailBestaetigtAm;
}
