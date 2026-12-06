import Link from "next/link";
import { redirect } from "next/navigation";
import { basisPrisma } from "@/lib/datenbank";
import { aktuellesKonto } from "@/lib/konto";
import { emailPflichtOffen, kontoEmailStand } from "@/lib/konto-email";
import { helferMailBereit } from "@/lib/helfer-mail";
import { mailEinstellungFuerFormular } from "@/lib/mail";
import { mailEinstellungenEntfernen, mailEinstellungenSpeichern } from "@/lib/mail-actions";
import { abmelden } from "@/lib/actions";
import { Button, Card, knopfKlassen } from "@/components/ui";
import { MailEinstellungen } from "@/components/mail-einstellungen";
import { MailHilfe } from "@/components/mail-hilfe";
import { KontoEmailKarte } from "@/components/konto-email-karte";

// Pflichtseite für den Admin (proxy.ts leitet hierher, solange etwas fehlt):
// erst E-Mail-Versand einrichten, dann die eigene Adresse per Code
// bestätigen. Ohne beides gäbe es bei vergessenem Passwort nur noch den Weg
// über den Server. Gilt beim ersten Start und für bestehende Instanzen nach
// dem Update.
export const dynamic = "force-dynamic";

export default async function EmailPflichtPage() {
  const konto = await aktuellesKonto();
  if (konto?.art !== "admin") redirect("/");

  const [gespeichert, mailBereit, stand, offen, betrieb] = await Promise.all([
    mailEinstellungFuerFormular(basisPrisma),
    helferMailBereit(),
    kontoEmailStand(),
    emailPflichtOffen(),
    basisPrisma.betrieb.findUnique({ where: { id: "standard" }, select: { email: true } }),
  ]);
  const vorschlag = betrieb?.email?.trim() || gespeichert?.absender || "";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Noch zwei Schritte</h1>
        <p className="text-sm text-muted">
          Damit du dein Passwort jederzeit selbst zurücksetzen kannst, braucht die App einen funktionierenden
          E-Mail-Versand und deine bestätigte Adresse. Danach geht es los.
        </p>
      </div>

      <Card>
        <div className="mb-4 flex items-center gap-2">
          <h2 className="text-lg font-semibold tracking-tight">1. E-Mail-Versand</h2>
          <MailHilfe />
        </div>
        <p className="mb-4 text-sm text-muted">
          Die Angaben findest du bei deinem Mailanbieter unter „Postausgangsserver“ bzw. „SMTP“. Hilfe für
          GMX, web.de, Gmail und andere über das i neben der Überschrift.
        </p>
        <MailEinstellungen
          gespeichert={gespeichert}
          speichern={mailEinstellungenSpeichern}
          entfernen={mailEinstellungenEntfernen}
        />
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-semibold tracking-tight">2. Deine E-Mail-Adresse</h2>
        <p className="mb-4 text-sm text-muted">
          Dorthin geht der Link, wenn du dein Passwort vergessen hast. Du bekommst einen Code zum Bestätigen.
        </p>
        <KontoEmailKarte stand={stand} mailBereit={mailBereit} vorschlag={vorschlag} benutzername={konto.name} pflicht />
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        {!offen && (
          <Link href="/" className={knopfKlassen()}>
            Fertig, los geht&apos;s
          </Link>
        )}
        <form action={abmelden}>
          <Button type="submit" variant="secondary">
            Abmelden
          </Button>
        </form>
      </div>
    </div>
  );
}
