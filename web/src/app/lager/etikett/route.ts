import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { bereichPflicht } from "@/lib/bereiche";
import { darfSchreiben } from "@/lib/konto";
import { etikettenErzeugen } from "@/lib/etikett-pdf";
import { abgelegteEtiketten, etikettenAblegen, etikettenLesen } from "@/lib/etikett-ablage";
import { belegtLesen, ETIKETT_MAX, etikettFormatLesen, istEtikettFeld, type EtikettInhalt } from "@/lib/etikett";

// Etiketten für Gebinde als PDF. Zwei Wege hierher:
//  - Posten-Fenster (Lager -> Erzeugnisse -> Etikett): schickt die fertigen
//    Etiketten ("etiketten", JSON) und die gewählten Felder. Die Etiketten
//    werden unter Dokumente -> Etiketten aufgehoben, die Feldwahl gemerkt.
//  - Dokumente -> Etiketten: schickt nur die Kennungen ("id") schon
//    aufgehobener Etiketten, z.B. um einen angefangenen Bogen aufzubrauchen.
// Gebucht wird nichts, ein Etikett ist reine Zugabe zum Bestand.
export async function POST(request: Request) {
  await bereichPflicht("lager");
  const formData = await request.formData();
  const format = etikettFormatLesen(formData.get("format")?.toString());
  const belegt = format === "bogen" ? belegtLesen(formData.get("belegt")?.toString()) : [];
  const ids = formData.getAll("id").map(String).slice(0, ETIKETT_MAX);
  const schreiben = await darfSchreiben();

  let etiketten: EtikettInhalt[];
  if (ids.length > 0) {
    // Reihenfolge wie angehakt.
    const gefunden = new Map((await abgelegteEtiketten(ids)).map((etikett) => [etikett.id, etikett]));
    etiketten = ids.flatMap((id) => gefunden.get(id) ?? []);
    if (schreiben && etiketten.length > 0) {
      await prisma.etikett.updateMany({ where: { id: { in: ids } }, data: { gedrucktAm: new Date() } });
      revalidatePath("/dokumente", "layout");
    }
  } else {
    etiketten = etikettenLesen(formData.get("etiketten")?.toString() ?? "[]");
    // Helfer mit "Nur lesen" drucken nur, gespeichert wird nichts.
    if (schreiben && etiketten.length > 0) {
      const felder = formData.getAll("feld").map(String).filter(istEtikettFeld);
      const etikettFelder = felder.join(",");
      await prisma.lagereinstellung.upsert({
        where: { id: "standard" },
        create: { id: "standard", etikettFelder, etikettFormat: format },
        update: { etikettFelder, etikettFormat: format },
      });
      await etikettenAblegen(etiketten, true);
      revalidatePath("/lager/erzeugnisse");
      revalidatePath("/dokumente", "layout");
    }
  }

  if (etiketten.length === 0) {
    return new NextResponse("Kein Etikett gewählt.", { status: 400 });
  }

  // Öffentliche Adresse wie beim QR-Bogen (Einstellungen -> QR-Codes).
  const kopfzeilen = await headers();
  const gastgeber = kopfzeilen.get("host") ?? "";
  const protokoll = kopfzeilen.get("x-forwarded-proto") ?? "https";

  const inhalt = await etikettenErzeugen(etiketten, format, `${protokoll}://${gastgeber}`, belegt);
  return new NextResponse(new Uint8Array(inhalt), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Etiketten.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
