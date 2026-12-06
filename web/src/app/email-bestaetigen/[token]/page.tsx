import { EmailBestaetigenFormular, LinkUngueltig } from "@/components/passwort-vergessen-formular";
import { helferZuEmailToken } from "@/lib/helfer-mail";

// Link aus der Mail, mit der ein Helfer seine Adresse bestätigt. Ohne
// Anmeldung erreichbar (siehe proxy.ts), 7 Tage gültig, einmal.
export const metadata = { referrer: "no-referrer" as const };

export default async function EmailBestaetigenPage({ params }: PageProps<"/email-bestaetigen/[token]">) {
  const { token } = await params;
  const helfer = await helferZuEmailToken(token);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background px-4">
      {helfer?.email ? <EmailBestaetigenFormular token={token} name={helfer.name} email={helfer.email} /> : <LinkUngueltig bestaetigung />}
    </div>
  );
}
