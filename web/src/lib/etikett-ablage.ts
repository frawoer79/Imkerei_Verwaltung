// Etiketten aufheben (Dokumente -> Etiketten): fertige Inhalte lesen,
// speichern und laden. Nur auf dem Server (Datenbank).

import { prisma } from "@/lib/prisma";
import { ETIKETT_MAX, istLagerCode, type EtikettInhalt } from "@/lib/etikett";

function text(wert: unknown, laenge: number): string {
  return typeof wert === "string" ? wert.trim().slice(0, laenge) : "";
}

type Zeile = { name: string; wert: string };

function zeilenLesen(roh: unknown): Zeile[] {
  return (Array.isArray(roh) ? roh : [])
    .slice(0, 12)
    .map((zeile: { name?: unknown; wert?: unknown }) => ({ name: text(zeile?.name, 30), wert: text(zeile?.wert, 120) }))
    .filter((zeile) => zeile.name && zeile.wert);
}

/// Etiketten, wie das Fenster sie schickt (JSON), geprüft und gekürzt.
export function etikettenLesen(roh: string): EtikettInhalt[] {
  let daten: unknown;
  try {
    daten = JSON.parse(roh);
  } catch {
    return [];
  }
  if (!Array.isArray(daten)) return [];
  return daten.slice(0, ETIKETT_MAX).map((eintrag) => {
    const code = text(eintrag?.code, 200);
    return {
      titel: text(eintrag?.titel, 80),
      gebinde: text(eintrag?.gebinde, 60) || null,
      zeilen: zeilenLesen(eintrag?.zeilen),
      // Nur Codes, die auch wieder ins Lager führen.
      code: code && istLagerCode(code) ? code : null,
    };
  });
}

export async function etikettenAblegen(etiketten: EtikettInhalt[], gedruckt: boolean): Promise<void> {
  if (etiketten.length === 0) return;
  const jetzt = new Date();
  await prisma.etikett.createMany({
    data: etiketten.map((etikett) => ({
      titel: etikett.titel,
      zeilen: etikett.zeilen,
      code: etikett.code,
      gebinde: etikett.gebinde ?? null,
      gedrucktAm: gedruckt ? jetzt : null,
    })),
  });
}

export type AbgelegtesEtikett = EtikettInhalt & { id: string; erstelltAm: Date; gedrucktAm: Date | null };

export async function abgelegteEtiketten(ids?: string[]): Promise<AbgelegtesEtikett[]> {
  const zeilen = await prisma.etikett.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
  });
  return zeilen.map((etikett) => ({
    id: etikett.id,
    titel: etikett.titel,
    gebinde: etikett.gebinde,
    zeilen: zeilenLesen(etikett.zeilen),
    code: etikett.code,
    erstelltAm: etikett.erstelltAm,
    gedrucktAm: etikett.gedrucktAm,
  }));
}
