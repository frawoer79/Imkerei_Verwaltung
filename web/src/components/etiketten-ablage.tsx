"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, WahlChip } from "@/components/ui";
import { FeldTitel } from "@/components/zaehler";
import { BogenPlatzWahl, EtikettVorschau } from "@/components/etikett-fenster";
import { bestaetigen } from "@/lib/bestaetigen";
import { kurzesDatum } from "@/lib/honig";
import { ETIKETT_FORMATE, ETIKETT_MAX, type EtikettFormat } from "@/lib/etikett";
import type { AbgelegtesEtikett } from "@/lib/etikett-ablage";

// Dokumente -> Etiketten: aufgehobene Etiketten anhaken und drucken, auf dem
// A4-Bogen auch ab einem angefangenen Bogen. Vorgewählt ist, was noch nie
// gedruckt wurde.
export function EtikettenAblage({
  etiketten,
  format: startFormat,
  loeschen,
}: {
  etiketten: AbgelegtesEtikett[];
  format: EtikettFormat;
  loeschen: (ids: string[]) => Promise<void>;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"offen" | "alle">(etiketten.some((e) => !e.gedrucktAm) ? "offen" : "alle");
  const [gewaehlt, setGewaehlt] = useState<string[]>(() =>
    etiketten.filter((etikett) => !etikett.gedrucktAm).map((etikett) => etikett.id).slice(0, ETIKETT_MAX)
  );
  const [format, setFormat] = useState<EtikettFormat>(startFormat);
  const [belegt, setBelegt] = useState<number[]>([]);
  const [loeschtGerade, startLoeschen] = useTransition();

  const sichtbar = filter === "offen" ? etiketten.filter((etikett) => !etikett.gedrucktAm) : etiketten;
  const masse = ETIKETT_FORMATE.find((eintrag) => eintrag.schluessel === format)!;
  // Gedruckt wird in der Reihenfolge der Liste.
  const auswahl = etiketten.filter((etikett) => gewaehlt.includes(etikett.id));
  const zuViele = auswahl.length > ETIKETT_MAX;
  const alleSichtbarenGewaehlt = sichtbar.length > 0 && sichtbar.every((etikett) => gewaehlt.includes(etikett.id));

  function umschalten(id: string) {
    setGewaehlt(gewaehlt.includes(id) ? gewaehlt.filter((eintrag) => eintrag !== id) : [...gewaehlt, id]);
  }

  async function loeschenFragen() {
    const n = auswahl.length;
    if (!(await bestaetigen(n === 1 ? "Das Etikett löschen?" : `${n} Etiketten löschen?`, { ja: "Löschen", gefahr: true })))
      return;
    startLoeschen(async () => {
      await loeschen(auswahl.map((etikett) => etikett.id));
      setGewaehlt([]);
    });
  }

  if (etiketten.length === 0) {
    return (
      <p className="text-sm text-muted">
        Noch keine Etiketten. Du erstellst sie im Lager: unter Erzeugnisse auf einen Posten tippen, dann „Etikett“.
      </p>
    );
  }

  return (
    <form
      method="post"
      action="/lager/etikett"
      target="_blank"
      className="flex flex-col gap-4"
      onSubmit={() => setTimeout(() => router.refresh(), 1500)}
    >
      <input type="hidden" name="format" value={format} />
      <input type="hidden" name="belegt" value={belegt.join(",")} />
      {auswahl.map((etikett) => (
        <input key={etikett.id} type="hidden" name="id" value={etikett.id} />
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="radiogroup" aria-label="Welche Etiketten zeigen?" className="flex flex-wrap gap-2">
          <WahlChip gruppe="etiketten-filter" aktiv={filter === "offen"} onWahl={() => setFilter("offen")}>
            Noch nicht gedruckt
          </WahlChip>
          <WahlChip gruppe="etiketten-filter" aktiv={filter === "alle"} onWahl={() => setFilter("alle")}>
            Alle
          </WahlChip>
        </div>
        {sichtbar.length > 0 && (
          <button
            type="button"
            onClick={() =>
              setGewaehlt(
                alleSichtbarenGewaehlt
                  ? gewaehlt.filter((id) => !sichtbar.some((etikett) => etikett.id === id))
                  : [...new Set([...gewaehlt, ...sichtbar.map((etikett) => etikett.id)])]
              )
            }
            className="min-h-11 text-sm text-accent hover:underline"
          >
            {alleSichtbarenGewaehlt ? "Keins wählen" : "Alle wählen"}
          </button>
        )}
      </div>

      {sichtbar.length === 0 ? (
        <p className="text-sm text-muted">Alle Etiketten sind schon gedruckt. Unter „Alle“ findest du sie wieder.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {sichtbar.map((etikett) => {
            const an = gewaehlt.includes(etikett.id);
            return (
              <li key={etikett.id}>
                <label
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${
                    an ? "border-accent bg-card" : "border-border bg-background"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={an}
                    onChange={() => umschalten(etikett.id)}
                    className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">
                      {[etikett.titel, etikett.gebinde].filter(Boolean).join(" · ")}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {etikett.zeilen.map((zeile) => zeile.wert).join(" · ") || "ohne weitere Angaben"}
                    </span>
                    <span className="block text-xs text-muted">
                      {etikett.gedrucktAm ? `gedruckt am ${kurzesDatum(etikett.gedrucktAm)}` : "noch nicht gedruckt"}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <FeldTitel>Größe</FeldTitel>
        <div role="radiogroup" aria-label="Größe" className="flex flex-wrap gap-2">
          {ETIKETT_FORMATE.map((eintrag) => (
            <WahlChip
              key={eintrag.schluessel}
              gruppe="ablage-format"
              aktiv={format === eintrag.schluessel}
              onWahl={() => setFormat(eintrag.schluessel)}
            >
              {eintrag.name}
            </WahlChip>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">{masse.hinweis}</p>
      </div>

      {format === "bogen" && <BogenPlatzWahl belegt={belegt} setBelegt={setBelegt} />}

      {auswahl[0] && (
        <div>
          <FeldTitel>Vorschau</FeldTitel>
          <EtikettVorschau inhalt={auswahl[0]} breite={masse.breite} hoehe={masse.hoehe} />
        </div>
      )}

      {zuViele && (
        <p className="text-sm text-gefahr">Höchstens {ETIKETT_MAX} Etiketten auf einmal, bitte weniger anhaken.</p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto text-sm text-muted">
          {auswahl.length === 1 ? "1 Etikett gewählt" : `${auswahl.length} Etiketten gewählt`}
        </span>
        <Button
          type="button"
          variant="secondary"
          disabled={auswahl.length === 0 || loeschtGerade}
          onClick={loeschenFragen}
        >
          Löschen
        </Button>
        <Button type="submit" disabled={auswahl.length === 0 || zuViele}>
          Als PDF drucken
        </Button>
      </div>
    </form>
  );
}
