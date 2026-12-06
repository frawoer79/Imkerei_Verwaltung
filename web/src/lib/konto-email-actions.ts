"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { aktuellesKonto } from "@/lib/konto";
import { istDemo } from "@/lib/demo";
import { bisherigesPasswortPruefen } from "@/lib/passwort-pruefen";
import { emailPflichtOffen, KONTO_EMAIL_PFAD, kontoEmailCodePruefen, kontoEmailCodeSenden } from "@/lib/konto-email";

// Konto-E-Mail des Admins setzen oder ändern (lib/konto-email.ts). Jede
// Aktion prüft selbst, dass der Admin angemeldet ist: der Browser kann
// Server-Aktionen direkt aufrufen.

export type KontoEmailState = { error: string | null; codeAn?: string; bestaetigt?: boolean };

async function nurAdmin() {
  const konto = await aktuellesKonto();
  if (konto?.art !== "admin" || istDemo()) throw new Error("Nur der Admin hat eine Konto-E-Mail.");
  return konto;
}

// Schritt 1: Passwort bestätigen, Code an die neue Adresse schicken.
// Jeder Ausgang landet sichtbar im Formular und im Protokoll des Servers
// (ohne Passwort), damit "es kommt nichts an" nachvollziehbar ist.
export async function kontoEmailCodeAnfordern(_vorher: KontoEmailState, formData: FormData): Promise<KontoEmailState> {
  const konto = await nurAdmin();
  const passwort = (formData.get("kontoPasswort") ?? "").toString();
  if (!passwort) return { error: "Bitte gib zur Bestätigung dein Passwort ein." };
  const passwortFehler = await bisherigesPasswortPruefen(konto, passwort);
  if (passwortFehler) return { error: passwortFehler };
  try {
    const { fehler, an } = await kontoEmailCodeSenden((formData.get("email") ?? "").toString());
    if (fehler) {
      console.error(`Konto-E-Mail: kein Code verschickt (${fehler})`);
      return { error: fehler };
    }
    console.log(`Konto-E-Mail: Code an ${an} verschickt.`);
    return { error: null, codeAn: an };
  } catch (fehler) {
    console.error("Konto-E-Mail: Code senden fehlgeschlagen:", fehler);
    return { error: "Der Code konnte nicht verschickt werden. Bitte gleich noch einmal versuchen." };
  }
}

// Schritt 2: Code eingeben. Auf der Pflichtseite geht es danach gleich los.
export async function kontoEmailCodeEingeben(vorher: KontoEmailState, formData: FormData): Promise<KontoEmailState> {
  await nurAdmin();
  const { fehler } = await kontoEmailCodePruefen((formData.get("code") ?? "").toString());
  if (fehler) return { error: fehler, codeAn: vorher.codeAn };
  revalidatePath("/einstellungen", "layout");
  revalidatePath(KONTO_EMAIL_PFAD);
  if (formData.get("pflicht") === "ja" && !(await emailPflichtOffen())) redirect("/");
  return { error: null, bestaetigt: true };
}
