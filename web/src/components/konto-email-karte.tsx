"use client";

import { useActionState, useState } from "react";
import { Button, Input, Label } from "@/components/ui";
import { kontoEmailCodeAnfordern, kontoEmailCodeEingeben, type KontoEmailState } from "@/lib/konto-email-actions";
import type { KontoEmailStand } from "@/lib/konto-email";

function Meldung({ text, art }: { text: string | null | undefined; art: "fehler" | "ok" }) {
  if (!text) return null;
  const farbe = art === "ok" ? "border-ok-rand bg-ok-flaeche text-ok" : "border-gefahr-rand bg-gefahr-flaeche text-gefahr";
  return <p className={`rounded-md border px-3 py-2 text-sm ${farbe}`}>{text}</p>;
}

// Konto-E-Mail des Admins: Adresse und Passwort eingeben, Code aus der Mail
// eintragen. Erst dann gilt die Adresse (lib/konto-email.ts).
export function KontoEmailKarte({
  stand,
  mailBereit,
  vorschlag,
  benutzername,
  pflicht = false,
}: {
  stand: KontoEmailStand;
  mailBereit: boolean;
  vorschlag: string;
  benutzername: string;
  pflicht?: boolean;
}) {
  const [anfordern, codeAnfordern, fordertGerade] = useActionState<KontoEmailState, FormData>(kontoEmailCodeAnfordern, {
    error: null,
  });
  const [eingeben, codeEingeben, prueftGerade] = useActionState<KontoEmailState, FormData>(kontoEmailCodeEingeben, {
    error: null,
  });
  const [andereAdresse, setAndereAdresse] = useState(false);

  const codeAn = anfordern.error ? null : (anfordern.codeAn ?? eingeben.codeAn ?? stand.emailNeu);
  const zeigeCode = Boolean(codeAn) && !andereAdresse && !eingeben.bestaetigt;

  return (
    <div className="flex max-w-md flex-col gap-4">
      {stand.bestaetigt && !eingeben.bestaetigt && (
        <p className="text-sm font-medium text-ok">Bestätigt: {stand.email}</p>
      )}
      {!stand.bestaetigt && !eingeben.bestaetigt && (
        <p className="text-sm font-medium text-warnung">Noch keine bestätigte Adresse.</p>
      )}
      <Meldung art="ok" text={eingeben.bestaetigt ? "Adresse bestätigt." : null} />

      {!mailBereit ? (
        <p className="text-sm text-muted">Richte zuerst den E-Mail-Versand ein. Danach bekommst du hier einen Code.</p>
      ) : zeigeCode ? (
        <form action={codeEingeben} className="flex flex-col gap-4">
          <Meldung art="fehler" text={eingeben.error} />
          <p className="rounded-md border border-ok-rand bg-ok-flaeche px-3 py-2 text-sm text-ok">
            Code an {codeAn} geschickt. Er gilt 15 Minuten.
          </p>
          <p className="text-sm text-muted">
            Keine Mail da? Schau auch im Spam-Ordner. Absender ist die Adresse aus Schritt 1. Einen neuen Code
            bekommst du nach einer Minute.
          </p>
          {pflicht && <input type="hidden" name="pflicht" value="ja" />}
          <div>
            <Label htmlFor="konto-code">Code aus der Mail</Label>
            <Input
              id="konto-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              required
              autoFocus
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={prueftGerade}>
              {prueftGerade ? "Wird geprüft …" : "Bestätigen"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setAndereAdresse(true)}>
              Neuer Code oder andere Adresse
            </Button>
          </div>
        </form>
      ) : (
        <form
          action={(formData) => {
            setAndereAdresse(false);
            codeAnfordern(formData);
          }}
          className="flex flex-col gap-4"
        >
          <Meldung art="fehler" text={anfordern.error} />
          <input type="text" name="benutzername" value={benutzername} autoComplete="username" readOnly hidden />
          <div>
            <Label htmlFor="konto-email">{stand.bestaetigt ? "Neue E-Mail-Adresse" : "E-Mail-Adresse"}</Label>
            <Input
              id="konto-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              defaultValue={stand.bestaetigt ? "" : vorschlag}
              required
            />
          </div>
          <div>
            <Label htmlFor="konto-passwort">Dein Passwort zur Bestätigung</Label>
            <Input id="konto-passwort" name="kontoPasswort" type="password" autoComplete="current-password" />
          </div>
          <div>
            <Button type="submit" disabled={fordertGerade}>
              {fordertGerade ? "Wird gesendet …" : "Code senden"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
