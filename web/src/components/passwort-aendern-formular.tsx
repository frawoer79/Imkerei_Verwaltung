"use client";

import { useActionState } from "react";
import { Button, Input, Label } from "@/components/ui";
import { eigenesPasswortAendern, type PasswortAendernState } from "@/lib/passwort-actions";
import { PASSWORT_HINWEIS, PASSWORT_MINDESTLAENGE } from "@/lib/passwort-regeln";

// Eigenes Passwort ändern, für jedes Konto (lib/passwort-actions.ts). Helfer
// mit Startpasswort sehen es zwangsweise beim ersten Anmelden.
// `benutzername` steht unsichtbar im Formular, damit Schlüsselbund und
// Passwortmanager das neue Passwort dem richtigen Zugang zuordnen.
export function PasswortAendernFormular({ erzwungen = false, benutzername }: { erzwungen?: boolean; benutzername: string }) {
  const [zustand, absenden, sendetGerade] = useActionState<PasswortAendernState, FormData>(eigenesPasswortAendern, {
    error: null,
  });

  return (
    <form action={absenden} className="flex max-w-md flex-col gap-4" data-lesen-erlaubt>
      {zustand.error && (
        <p className="rounded-md border border-gefahr-rand bg-gefahr-flaeche px-3 py-2 text-sm text-gefahr">{zustand.error}</p>
      )}
      {zustand.gespeichert && (
        <p className="rounded-md border border-ok-rand bg-ok-flaeche px-3 py-2 text-sm text-ok">
          Neues Passwort gespeichert. Andere Geräte sind abgemeldet.
        </p>
      )}
      <input type="text" name="benutzername" value={benutzername} autoComplete="username" readOnly hidden />
      <div>
        <Label htmlFor="bisher">{erzwungen ? "Startpasswort" : "Bisheriges Passwort"}</Label>
        <Input id="bisher" name="bisher" type="password" autoComplete="current-password" required />
      </div>
      <div>
        <Label htmlFor="passwort">Neues Passwort</Label>
        <Input
          id="passwort"
          name="passwort"
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORT_MINDESTLAENGE}
        />
        <p className="mt-1 text-xs text-muted">{PASSWORT_HINWEIS}</p>
      </div>
      <div>
        <Label htmlFor="passwortWiederholung">Neues Passwort wiederholen</Label>
        <Input
          id="passwortWiederholung"
          name="passwortWiederholung"
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORT_MINDESTLAENGE}
        />
      </div>
      <div>
        <Button type="submit" disabled={sendetGerade} data-lesen-erlaubt>
          {sendetGerade ? "Wird gespeichert …" : "Passwort speichern"}
        </Button>
      </div>
    </form>
  );
}
