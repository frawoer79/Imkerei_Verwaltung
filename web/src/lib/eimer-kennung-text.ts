// Lesbare Kennung eines Eimers, z.B. "FRÜ-2026-003" - ohne Datenbank, damit
// Fenster und Server dieselbe Schreibweise nutzen.

/// Kürzel aus dem Namen der Sorte (sonst des Erzeugnisses): die ersten drei
/// Buchstaben, groß. "Frühtracht" -> "FRÜ", "Waldhonig" -> "WAL".
export function kennungKuerzel(name: string | null | undefined): string {
  const buchstaben = (name ?? "").replace(/[^\p{L}]/gu, "").toLocaleUpperCase("de-DE").replace(/ẞ/g, "SS");
  return buchstaben.slice(0, 3) || "EIM";
}

export function kennungText(kuerzel: string, jahr: number, nummer: number): string {
  return `${kuerzel}-${jahr}-${String(nummer).padStart(3, "0")}`;
}

/// So heißt ein Eimer in Listen und auf dem Etikett.
export function eimerBezeichnung(eimer: { kennung?: string | null; nummer: number | null }): string {
  if (eimer.kennung) return eimer.kennung;
  return eimer.nummer === null ? "ohne Nummer" : `Nr. ${eimer.nummer}`;
}
