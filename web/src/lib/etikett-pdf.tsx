import { Document, Font, Page, StyleSheet, Text, View, Image, renderToBuffer } from "@react-pdf/renderer";
import { qrCodePng } from "@/lib/qr-bild";
import { BOGEN_PLAETZE, ETIKETT_FORMATE, type EtikettFormat, type EtikettInhalt } from "@/lib/etikett";

// Etiketten für Gebinde im Lager als PDF (siehe lib/etikett.ts). Je nach
// Format ein Etikett je Seite (Etikettendrucker, A6) oder 8 Stück auf einem
// A4-Bogen. Der QR-Code führt über /qr/<kennung> direkt zum Gebinde.

// Keine Silbentrennung: "unbearbeitet" bleibt ein Wort. Nur sehr lange
// Wörter dürfen zur Not irgendwo umbrechen, damit nichts abgeschnitten wird.
Font.registerHyphenationCallback((wort) => (wort.length > 16 ? [...wort] : [wort]));

const MM = 2.834645669; // 1 mm in PDF-Punkten
const TINTE = "#17191b";
const GRAU = "#5f655f";
const ZEILENHOEHE = 1.2;

const stil = StyleSheet.create({
  bogen: { flexDirection: "row", flexWrap: "wrap" },
});

// Breite eines Textes in Helvetica, grob nach oben geschätzt (in Schriftgrößen).
// Großbuchstaben und breite Zeichen zählen mehr, damit die Schätzung lieber
// zu breit als zu schmal ausfällt.
function textBreite(text: string, groesse: number, fett: boolean): number {
  let summe = 0;
  for (const zeichen of text) {
    if (/[MWmw@]/.test(zeichen)) summe += 0.92;
    else if (/[A-ZÄÖÜ]/.test(zeichen)) summe += 0.74;
    else if (/[ijlt.,:;'| !]/.test(zeichen)) summe += 0.32;
    else summe += 0.6;
  }
  return summe * groesse * (fett ? 1.06 : 1);
}

// Wie viele Zeilen braucht ein Text bei dieser Breite? null = ein einzelnes
// Wort ist breiter als die Spalte.
function zeilenZahl(text: string, groesse: number, breite: number, fett: boolean): number | null {
  const leer = textBreite(" ", groesse, fett);
  let zeilen = 1;
  let belegt = 0;
  for (const wort of text.split(/\s+/).filter(Boolean)) {
    const w = textBreite(wort, groesse, fett);
    if (w > breite) return null;
    if (belegt === 0) belegt = w;
    else if (belegt + leer + w <= breite) belegt += leer + w;
    else {
      zeilen += 1;
      belegt = w;
    }
  }
  return zeilen;
}

// Schriftgröße so wählen, dass alles in die Textspalte passt: erst nur
// verkleinern, solange ein Wort zu breit oder der Text zu hoch ist.
function passendeGroessen(inhalt: EtikettInhalt, spalteBreite: number, spalteHoehe: number, massstab: number) {
  for (let faktor = 1; faktor >= 0.5; faktor -= 0.05) {
    const titel = 15 * massstab * faktor;
    const text = 9 * massstab * faktor;
    const abstand = 1.2 * MM * massstab * faktor;
    const nameBreite = Math.max(...inhalt.zeilen.map((z) => textBreite(z.name, text, false)), 0) + 2 * MM * faktor;
    const wertBreite = spalteBreite - nameBreite - 4;
    const titelZeilen = zeilenZahl(inhalt.titel, titel, spalteBreite, true);
    const wertZeilen = inhalt.zeilen.map((z) => zeilenZahl(z.wert, text, wertBreite, true));
    if (titelZeilen === null || wertZeilen.some((zahl) => zahl === null) || wertBreite < 10 * MM) continue;
    const hoehe =
      titelZeilen * titel * ZEILENHOEHE +
      1 * MM +
      wertZeilen.reduce<number>((summe, zahl) => summe + (zahl ?? 1) * text * ZEILENHOEHE, 0) +
      abstand * inhalt.zeilen.length;
    if (hoehe <= spalteHoehe) return { titel, text, abstand, nameBreite, wertBreite };
  }
  // Passt auch ganz klein nicht: kleinste Größe, lange Wörter brechen um,
  // überzähliges schneidet die Textspalte ab - den QR-Code berührt nichts.
  const text = 9 * massstab * 0.5;
  const nameBreite = Math.max(...inhalt.zeilen.map((z) => textBreite(z.name, text, false)), 0) + MM;
  return { titel: 15 * massstab * 0.5, text, abstand: 0.6 * MM * massstab, nameBreite, wertBreite: spalteBreite - nameBreite - 4 };
}

function Etikett({
  inhalt,
  png,
  breite,
  hoehe,
  rahmen,
}: {
  inhalt: EtikettInhalt;
  png: Buffer | null;
  breite: number;
  hoehe: number;
  rahmen: boolean;
}) {
  const hochkant = hoehe > breite;
  // Schrift wächst mit dem Etikett: 50 mm hoch = 15/9 pt.
  const massstab = hochkant ? 1.5 : Math.min(hoehe / 50, 1.35);
  const rand = 4 * MM;
  const luecke = 3 * MM;
  const innenBreite = breite * MM - 2 * rand;
  const innenHoehe = hoehe * MM - 2 * rand;
  const qrGroesse = png ? (hochkant ? 50 * MM : Math.min(innenHoehe, breite * 0.34 * MM)) : 0;
  // Feste Spalten: Text links (oder oben), QR-Code rechts (oder unten).
  const spalteBreite = hochkant || !png ? innenBreite : innenBreite - qrGroesse - luecke;
  const spalteHoehe = hochkant && png ? innenHoehe - qrGroesse - luecke : innenHoehe;
  const g = passendeGroessen(inhalt, spalteBreite, spalteHoehe, massstab);

  return (
    <View
      style={{
        width: breite * MM,
        height: hoehe * MM,
        padding: rand,
        flexDirection: hochkant ? "column" : "row",
        justifyContent: "space-between",
        borderWidth: rahmen ? 0.25 : 0,
        borderColor: "#c9cdc6",
        overflow: "hidden",
      }}
    >
      <View style={{ width: spalteBreite, height: spalteHoehe, gap: g.abstand, overflow: "hidden" }}>
        <Text style={{ fontSize: g.titel, fontFamily: "Helvetica-Bold", color: TINTE, marginBottom: 1 * MM }}>
          {inhalt.titel}
        </Text>
        {inhalt.zeilen.map((zeile) => (
          <View key={zeile.name} style={{ flexDirection: "row", gap: 4 }}>
            <Text style={{ fontSize: g.text, color: GRAU, width: g.nameBreite }}>{zeile.name}</Text>
            <Text style={{ fontSize: g.text, color: TINTE, width: g.wertBreite, fontFamily: "Helvetica-Bold" }}>
              {zeile.wert}
            </Text>
          </View>
        ))}
      </View>
      {png && (
        <View
          style={{
            width: hochkant ? innenBreite : qrGroesse,
            flexShrink: 0,
            alignItems: "center",
            justifyContent: hochkant ? "flex-end" : "center",
          }}
        >
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf-Image, kein HTML-<img> */}
          <Image src={png} style={{ width: qrGroesse, height: qrGroesse }} />
        </View>
      )}
    </View>
  );
}

export async function etikettenErzeugen(
  etiketten: EtikettInhalt[],
  format: EtikettFormat,
  basisAdresse: string,
  /// Nur beim A4-Bogen: Plätze (0-7, zeilenweise), die auf dem ersten Bogen
  /// schon weg sind. Dort bleibt das Feld leer, so lässt sich ein
  /// angefangener Bogen aufbrauchen.
  belegt: number[] = []
): Promise<Buffer> {
  const masse = ETIKETT_FORMATE.find((eintrag) => eintrag.schluessel === format) ?? ETIKETT_FORMATE[0];
  const mitBild = await Promise.all(
    etiketten.map(async (inhalt) => ({
      inhalt,
      png: inhalt.code ? await qrCodePng(`${basisAdresse}/qr/${encodeURIComponent(inhalt.code)}`) : null,
    }))
  );

  if (format === "bogen") {
    const proSeite = BOGEN_PLAETZE;
    // Belegte Plätze des ersten Bogens als Lücken einschieben.
    const plaetze: ((typeof mitBild)[number] | null)[] = [];
    let rest = [...mitBild];
    for (let platz = 0; platz < proSeite && rest.length > 0; platz++) {
      if (belegt.includes(platz)) plaetze.push(null);
      else plaetze.push(rest.shift()!);
    }
    plaetze.push(...rest);
    rest = [];
    const seiten: (typeof plaetze)[] = [];
    for (let index = 0; index < plaetze.length; index += proSeite) seiten.push(plaetze.slice(index, index + proSeite));
    return renderToBuffer(
      <Document title="Etiketten">
        {seiten.map((seite, seitenIndex) => (
          <Page key={seitenIndex} size="A4" style={{ backgroundColor: "#ffffff" }}>
            <View style={stil.bogen}>
              {seite.map((etikett, index) =>
                etikett ? (
                  <Etikett key={index} inhalt={etikett.inhalt} png={etikett.png} breite={105} hoehe={74} rahmen />
                ) : (
                  <View key={index} style={{ width: 105 * MM, height: 74 * MM }} />
                )
              )}
            </View>
          </Page>
        ))}
      </Document>
    );
  }

  return renderToBuffer(
    <Document title="Etiketten">
      {mitBild.map((etikett, index) => (
        <Page key={index} size={[masse.breite * MM, masse.hoehe * MM]} style={{ backgroundColor: "#ffffff" }}>
          <Etikett
            inhalt={etikett.inhalt}
            png={etikett.png}
            breite={masse.breite}
            hoehe={masse.hoehe}
            rahmen={false}
          />
        </Page>
      ))}
    </Document>
  );
}
