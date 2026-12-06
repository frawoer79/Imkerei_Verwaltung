import { createHash, randomInt } from "crypto";
import { basisPrisma } from "@/lib/datenbank";
import { abschluss, helferEmailPruefen, helferMailBereit, senden } from "@/lib/helfer-mail";
import { hauptBenutzername } from "@/lib/hauptzugang";

export { emailPflichtOffen, KONTO_EMAIL_PFAD } from "@/lib/konto-email-pflicht";

// Konto-E-Mail des Admins. Dorthin gehen "Passwort vergessen" und
// Sicherheitshinweise. Eine Adresse gilt erst, wenn der Admin den 6-stelligen
// Code aus einer Mail an genau diese Adresse eingegeben hat. Das beweist
// zweierlei: Der Versand klappt, und die Adresse gehört ihm.
// Beim Ändern gilt die bisherige Adresse weiter, bis die neue bestätigt ist.
// Danach bekommt die alte einen Hinweis, damit eine heimliche Änderung
// auffällt.

export const CODE_GUELTIG_MINUTEN = 15;
const CODE_MAX_VERSUCHE = 5;
const CODE_PAUSE_MS = 60 * 1000;

function codeHash(code: string): string {
  return createHash("sha256").update(`konto-email:${code}`).digest("hex");
}

export type KontoEmailStand = {
  email: string | null;
  bestaetigt: boolean;
  emailNeu: string | null;
  codeOffen: boolean;
};

export async function kontoEmailStand(): Promise<KontoEmailStand> {
  const zugang = await basisPrisma.hauptzugang.findUnique({ where: { id: "standard" } });
  const codeOffen = Boolean(
    zugang?.emailNeu && zugang.emailCodeHash && zugang.emailCodeGueltigBis && zugang.emailCodeGueltigBis > new Date(),
  );
  return {
    email: zugang?.email ?? null,
    bestaetigt: Boolean(zugang?.email && zugang.emailBestaetigtAm),
    emailNeu: codeOffen ? (zugang?.emailNeu ?? null) : null,
    codeOffen,
  };
}

// Bestätigte Adresse für "Passwort vergessen", sonst null.
export async function bestaetigteKontoEmail(): Promise<string | null> {
  const stand = await kontoEmailStand();
  return stand.bestaetigt ? stand.email : null;
}

// Schickt einen Code an die neue Adresse. Der Aufrufer hat das Passwort schon
// geprüft.
export async function kontoEmailCodeSenden(eingabe: string): Promise<{ fehler: string | null; an?: string }> {
  const geprueft = helferEmailPruefen(eingabe);
  if ("fehler" in geprueft) return { fehler: geprueft.fehler };
  const email = geprueft.email;
  if (!email) return { fehler: "Bitte eine E-Mail-Adresse eintragen." };
  if (!(await helferMailBereit())) return { fehler: "Richte zuerst den E-Mail-Versand ein und schicke eine Testmail." };

  const zugang = await basisPrisma.hauptzugang.findUnique({ where: { id: "standard" } });
  if (zugang?.email?.toLowerCase() === email.toLowerCase() && zugang.emailBestaetigtAm) {
    return { fehler: "Diese Adresse ist schon bestätigt." };
  }
  if (zugang?.emailCodeGesendetAm && Date.now() - zugang.emailCodeGesendetAm.getTime() < CODE_PAUSE_MS) {
    return { fehler: "Bitte warte eine Minute, bevor du einen neuen Code anforderst." };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const jetzt = new Date();
  const daten = {
    emailNeu: email,
    emailCodeHash: codeHash(code),
    emailCodeGueltigBis: new Date(jetzt.getTime() + CODE_GUELTIG_MINUTEN * 60 * 1000),
    emailCodeVersuche: 0,
    emailCodeGesendetAm: jetzt,
  };
  // Auf einer Instanz mit ANMELDUNG_PASSWORT gibt es die Zeile evtl. noch
  // nicht. Dann entsteht sie ohne Passwort (das aus der Umgebung gilt weiter).
  await basisPrisma.hauptzugang.upsert({
    where: { id: "standard" },
    create: { id: "standard", benutzername: await hauptBenutzername(), passwortHash: "", ...daten },
    update: daten,
  });

  const text = [
    "Hallo,",
    "",
    "dein Bestätigungscode für die Imkereiverwaltung:",
    "",
    `    ${code}`,
    "",
    `Gib ihn in der App ein. Er gilt ${CODE_GUELTIG_MINUTEN} Minuten.`,
    "Danach gehen „Passwort vergessen“ und Sicherheitshinweise an diese Adresse.",
    "",
    "Hast du nichts angefordert, ignoriere diese Mail.",
    "",
    abschluss(),
  ].join("\n");
  const { fehler } = await senden(email, "Bestätigungscode für die Imkereiverwaltung", text);
  if (fehler) return { fehler: `Die Mail ging nicht raus: ${fehler}.` };
  return { fehler: null, an: email };
}

// Prüft den Code. Nach 5 falschen Eingaben verfällt er.
export async function kontoEmailCodePruefen(eingabe: string): Promise<{ fehler: string | null }> {
  const code = eingabe.replace(/\s/g, "");
  const zugang = await basisPrisma.hauptzugang.findUnique({ where: { id: "standard" } });
  if (!zugang?.emailNeu || !zugang.emailCodeHash || !zugang.emailCodeGueltigBis || zugang.emailCodeGueltigBis < new Date()) {
    return { fehler: "Der Code ist abgelaufen. Fordere einen neuen an." };
  }
  if (codeHash(code) !== zugang.emailCodeHash) {
    const versuche = zugang.emailCodeVersuche + 1;
    const verfallen = versuche >= CODE_MAX_VERSUCHE;
    await basisPrisma.hauptzugang.update({
      where: { id: "standard" },
      data: verfallen
        ? { emailCodeVersuche: versuche, emailCodeHash: null, emailCodeGueltigBis: null }
        : { emailCodeVersuche: versuche },
    });
    return {
      fehler: verfallen
        ? "Zu viele falsche Eingaben. Der Code gilt nicht mehr, fordere einen neuen an."
        : "Der Code stimmt nicht.",
    };
  }

  const alteAdresse = zugang.emailBestaetigtAm ? zugang.email : null;
  const neueAdresse = zugang.emailNeu;
  // Nur wenn in der Zwischenzeit kein neuer Code angefordert wurde.
  const { count } = await basisPrisma.hauptzugang.updateMany({
    where: { id: "standard", emailCodeHash: zugang.emailCodeHash },
    data: {
      email: neueAdresse,
      emailBestaetigtAm: new Date(),
      emailNeu: null,
      emailCodeHash: null,
      emailCodeGueltigBis: null,
      emailCodeVersuche: 0,
      emailCodeGesendetAm: null,
    },
  });
  if (count === 0) return { fehler: "Der Code ist abgelaufen. Fordere einen neuen an." };

  if (alteAdresse && alteAdresse.toLowerCase() !== neueAdresse.toLowerCase()) {
    const text = [
      "Hallo,",
      "",
      `die E-Mail-Adresse deines Zugangs zur Imkereiverwaltung wurde gerade auf ${neueAdresse} geändert.`,
      "Links bei „Passwort vergessen“ gehen ab jetzt dorthin.",
      "",
      "Warst du das nicht? Dann melde dich sofort an, ändere dein Passwort und trage deine Adresse wieder ein.",
      "",
      abschluss(),
    ].join("\n");
    const { fehler } = await senden(alteAdresse, "Deine E-Mail-Adresse wurde geändert", text);
    if (fehler) console.error(`Hinweis an die bisherige Konto-E-Mail ging nicht raus: ${fehler}`);
  }
  return { fehler: null };
}
