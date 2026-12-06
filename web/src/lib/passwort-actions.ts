"use server";

import { redirect } from "next/navigation";
import { basisPrisma } from "@/lib/datenbank";
import { aktuellesKonto } from "@/lib/konto";
import { ADMIN_KONTO, passwortHashen } from "@/lib/anmeldung";
import { hauptzugangPasswortSetzen } from "@/lib/hauptzugang";
import { bisherigesPasswortPruefen } from "@/lib/passwort-pruefen";
import { istDemo } from "@/lib/demo";
import { nutzerKonto } from "@/lib/nutzer";
import { passwortRegelnPruefen } from "@/lib/passwort-regeln";
import { sitzungSetzen } from "@/lib/sitzung";

// Eigenes Passwort ändern, für jedes Konto: Admin und Tester auf der Seite
// Bienenhalter, Helfer auf ihrer Seite Passwort (beim ersten Anmelden
// zwangsweise). Schutz gegen Missbrauch, etwa wenn jemand an einem offenen
// Gerät sitzt:
// - Das bisherige Passwort muss stimmen (lib/passwort-pruefen.ts, mit Sperre
//   nach Fehlversuchen).
// - Mindestanforderungen aus lib/passwort-regeln.ts.
// - Danach gelten alle anderen Sitzungen nicht mehr, dieses Gerät bekommt
//   gleich eine neue.
// - Ein offener "Passwort vergessen"-Link verfällt.
// - Passwörter landen weder im Protokoll noch in der Historie (die Tabellen
//   der Zugänge schreibt lib/historie.ts nicht mit) und gehen nie ans Formular
//   zurück.
// - In der öffentlichen Demo gesperrt.

export type PasswortAendernState = { error: string | null; gespeichert?: boolean };

export async function eigenesPasswortAendern(
  _vorherigerZustand: PasswortAendernState,
  formData: FormData,
): Promise<PasswortAendernState> {
  if (istDemo()) return { error: "In der Demo lässt sich das Passwort nicht ändern." };
  const konto = await aktuellesKonto();
  if (!konto) return { error: "Bitte melde dich neu an." };

  const bisher = (formData.get("bisher") ?? "").toString();
  const neu = (formData.get("passwort") ?? "").toString();
  const wiederholung = (formData.get("passwortWiederholung") ?? "").toString();
  const benutzername = konto.name;

  const passwortFehler = await bisherigesPasswortPruefen(konto, bisher);
  if (passwortFehler) return { error: passwortFehler };
  const warStartpasswort = konto.art === "nutzer" && konto.passwortAendern;

  const regelFehler = passwortRegelnPruefen(neu, benutzername);
  if (regelFehler) return { error: regelFehler };
  if (neu !== wiederholung) return { error: "Die beiden neuen Passwörter stimmen nicht überein." };
  if (neu === bisher) return { error: "Bitte ein anderes Passwort als das bisherige wählen." };

  const jetzt = new Date();
  let sitzungsKonto: string;
  if (konto.art === "admin") {
    await hauptzugangPasswortSetzen(neu);
    sitzungsKonto = ADMIN_KONTO;
  } else if (konto.art === "nutzer") {
    await basisPrisma.nutzer.update({
      where: { id: konto.nutzerId },
      data: {
        passwortHash: passwortHashen(neu),
        passwortAendern: false,
        sitzungenGueltigAb: jetzt,
        resetTokenHash: null,
        resetGueltigBis: null,
      },
    });
    sitzungsKonto = nutzerKonto(konto.nutzerId);
  } else {
    await basisPrisma.testzugang.update({
      where: { id: konto.testzugangId },
      data: { passwortHash: passwortHashen(neu), sitzungenGueltigAb: jetzt },
    });
    sitzungsKonto = konto.testzugangId;
  }
  // Neues Cookie, ausgestellt nach dem Stichtag: dieses Gerät bleibt
  // angemeldet, alle anderen nicht.
  await sitzungSetzen(sitzungsKonto);

  if (warStartpasswort) redirect("/");
  return { error: null, gespeichert: true };
}
