"use client";

// Kleine Bausteine der Lager-Fenster, auch fürs Etikett genutzt.

export function FeldTitel({ children }: { children: React.ReactNode }) {
  return <p className="mb-1.5 text-sm font-medium text-muted">{children}</p>;
}

// Stückzahl mit − und +, die Zahl lässt sich auch direkt eintippen.
export function Zaehler({
  id,
  name,
  wert,
  setWert,
  min,
  max,
  beschriftung,
}: {
  id: string;
  name: string;
  wert: number;
  setWert: (wert: number) => void;
  min: number;
  max?: number;
  beschriftung: string;
}) {
  const begrenzen = (zahl: number) => Math.max(min, max === undefined ? zahl : Math.min(max, zahl));
  return (
    <div className="flex w-max items-stretch overflow-hidden rounded-lg border border-rand-bedienung">
      <button
        type="button"
        aria-label={`${beschriftung}: eins weniger`}
        onClick={() => setWert(begrenzen(wert - 1))}
        disabled={wert <= min}
        className="h-11 w-11 bg-background text-xl disabled:opacity-40"
      >
        −
      </button>
      <input
        id={id}
        name={name}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        aria-label={beschriftung}
        value={Number.isNaN(wert) ? "" : wert}
        onChange={(event) => setWert(begrenzen(Math.round(Number(event.target.value) || 0)))}
        className="w-16 bg-card text-center text-lg font-semibold tabular-nums outline-none [appearance:textfield] focus:ring-1 focus:ring-accent [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        aria-label={`${beschriftung}: eins mehr`}
        onClick={() => setWert(begrenzen(wert + 1))}
        disabled={max !== undefined && wert >= max}
        className="h-11 w-11 bg-background text-xl disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

