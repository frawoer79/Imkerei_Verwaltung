import { cookies } from "next/headers";
import {
  erzeugnisBestandUebersicht,
  etikettWahl,
  LAGER_ANSICHT_COOKIE,
  lagerorteListe,
  warenwertAn,
  type ErzeugnisBestand,
} from "@/lib/lager";
import { lagerCodeLesen, postenSchluessel } from "@/lib/etikett";
import { prisma } from "@/lib/prisma";
import {
  erzeugnisEinlagern,
  erzeugnisAuslagern,
  erzeugnisAbfuellen,
  erzeugnisBuchungLoeschen,
  erzeugnistypAnlegen,
  erzeugnistypUmbenennen,
  erzeugnistypLoeschen,
  lagerlisteErstellen,
  eimerNachwiegen,
  erzeugnisUmlagern,
  lagerAnsichtSetzen,
} from "@/lib/actions";
import { Card } from "@/components/ui";
import { ErzeugnisUebersicht } from "@/components/erzeugnis-uebersicht";
import { LagerlisteExport } from "@/components/lagerliste-export";
import { LagerlistenKarte } from "@/components/lagerlisten-karte";
import { LagerUmschalter } from "@/components/lager-umschalter";
import { SeitenNavigation } from "@/components/seiten-navigation";
import { bereichPflicht } from "@/lib/bereiche";

type Oeffnen = { erzeugnistypId: string; schluessel: string; eimerId: string | null };

// Gescanntes Etikett (?qr=<kennung>, siehe lib/etikett.ts): welcher Posten
// gehört dazu? Ein Eimer wird überall gefunden, auch nach Umlagern. Bei
// einem Posten zählt zuerst der Lagerort vom Etikett, sonst irgendein Ort
// mit derselben Sorte, demselben Zustand und Gebinde.
function gescanntenPostenFinden(code: string, erzeugnisse: ErzeugnisBestand[]): Oeffnen | null {
  const angabe = lagerCodeLesen(code);
  if (!angabe) return null;
  for (const typ of erzeugnisse) {
    if (angabe.art === "eimer") {
      const posten = typ.posten.find((eintrag) => eintrag.eimer.some((eimer) => eimer.id === angabe.eimerId));
      if (posten) return { erzeugnistypId: typ.id, schluessel: postenSchluessel(posten), eimerId: angabe.eimerId };
      continue;
    }
    if (typ.id !== angabe.erzeugnistypId) continue;
    const passend = typ.posten.filter(
      (posten) =>
        posten.sorteId === angabe.sorteId && posten.zustand === angabe.zustand && posten.gebindeId === angabe.gebindeId
    );
    const posten = passend.find((eintrag) => eintrag.lagerortId === angabe.lagerortId) ?? passend[0];
    if (posten) return { erzeugnistypId: typ.id, schluessel: postenSchluessel(posten), eimerId: null };
  }
  return null;
}

// Lager, Teil Erzeugnisse: Honig, Wachs und Co. aus einem Zu-/Abgangsverlauf.
export default async function LagerErzeugnissePage({ searchParams }: { searchParams: Promise<{ qr?: string }> }) {
  await bereichPflicht("lager");
  const { qr } = await searchParams;

  const ansicht = (await cookies()).get(LAGER_ANSICHT_COOKIE)?.value === "kacheln" ? "kacheln" : "liste";
  const [erzeugnisse, lagerorte, warenwert, etiketten, betrieb] = await Promise.all([
    erzeugnisBestandUebersicht(),
    lagerorteListe(),
    warenwertAn(),
    etikettWahl(),
    prisma.betrieb.findUnique({ where: { id: "standard" }, select: { halterName: true, menueName: true } }),
  ]);
  const oeffnen = qr ? gescanntenPostenFinden(qr, erzeugnisse) : null;

  return (
    <div className="flex flex-col gap-6">
      <SeitenNavigation hauptseite className="-mb-3" />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Erzeugnisse</h1>
        <p className="text-sm text-muted">Honig, Wachs und Co., die du vorrätig hast.</p>
      </div>
      <LagerUmschalter aktiv="erzeugnisse" />

      {qr && !oeffnen && (
        <p role="status" className="rounded-lg border border-warnung-rand bg-warnung-flaeche px-4 py-3 text-sm text-warnung">
          Das Gebinde von diesem Etikett ist nicht mehr im Lager. Es wurde wohl schon ausgelagert oder abgefüllt.
        </p>
      )}

      <Card>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2 className="text-lg font-semibold">Bestand</h2>
          <LagerlisteExport art="ERZEUGNISSE" erstellen={lagerlisteErstellen} />
        </div>
        <p className="mb-4 text-sm text-muted">
          Einlagern über den Knopf. Tipp auf einen Posten zum Auslagern, Abfüllen, Umlagern oder für ein Etikett.
        </p>
        <ErzeugnisUebersicht
          erzeugnisse={erzeugnisse}
          lagerorte={lagerorte}
          einlagern={erzeugnisEinlagern}
          auslagern={erzeugnisAuslagern}
          abfuellen={erzeugnisAbfuellen}
          buchungLoeschen={erzeugnisBuchungLoeschen}
          erzeugnisAnlegen={erzeugnistypAnlegen}
          erzeugnisUmbenennen={erzeugnistypUmbenennen}
          erzeugnisLoeschen={erzeugnistypLoeschen}
          nachwiegen={eimerNachwiegen}
          umlagern={erzeugnisUmlagern}
          ansicht={ansicht}
          ansichtSetzen={lagerAnsichtSetzen}
          warenwert={warenwert}
          etikettWahl={etiketten}
          imkerei={betrieb?.menueName || betrieb?.halterName || null}
          oeffnen={oeffnen}
        />
      </Card>

      <LagerlistenKarte art="ERZEUGNISSE" />
    </div>
  );
}
