// Umlagern: ein Posten wechselt den Lagerort. Gebucht wird ein Abgang am
// alten und ein Zugang am neuen Ort, beide mit diesem Grund. Am Bestand ändert
// sich nichts, deshalb zählen solche Buchungen weder als Zu- noch als Abgang.
export const UMLAGERN_GRUND = "Umlagern";

/// Ältere Eimer ohne eigenen Datensatz werden einmalig einzeln erfasst
/// (lib/eimer-kennung.ts): Abgang ohne und Zugang je Eimer, wie beim
/// Umlagern ohne Wirkung auf den Bestand und als Paar zu behandeln.
export const EIMER_ERFASST_GRUND = "Eimer einzeln erfasst";

export function istUmlagernGrund(grund: string | null | undefined): boolean {
  return grund === UMLAGERN_GRUND || grund === EIMER_ERFASST_GRUND;
}
