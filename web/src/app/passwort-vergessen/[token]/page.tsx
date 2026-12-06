import { LinkUngueltig, PasswortPerLinkFormular } from "@/components/passwort-vergessen-formular";
import { kontoZuResetToken } from "@/lib/helfer-mail";
import { NUTZER_PASSWORT_MINDESTLAENGE } from "@/lib/nutzer";

// Der Link steht in der Adresse. Kein Referrer, damit er nie an eine andere
// Seite weitergereicht wird.
export const metadata = { referrer: "no-referrer" as const };

// Link aus der "Passwort vergessen"-Mail. Ohne Anmeldung erreichbar (siehe
// proxy.ts), gilt eine Stunde und nur einmal.
export default async function PasswortPerLinkPage({ params }: PageProps<"/passwort-vergessen/[token]">) {
  const { token } = await params;
  const konto = await kontoZuResetToken(token);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background px-4">
      {konto ? (
        <PasswortPerLinkFormular token={token} name={konto.name} mindestlaenge={NUTZER_PASSWORT_MINDESTLAENGE} />
      ) : (
        <LinkUngueltig />
      )}
    </div>
  );
}
