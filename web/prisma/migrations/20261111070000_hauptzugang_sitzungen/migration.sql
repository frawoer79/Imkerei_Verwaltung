-- Admin kann sein Passwort in der App ändern, andere Geräte werden abgemeldet.
ALTER TABLE "Hauptzugang" ADD COLUMN "sitzungenGueltigAb" TIMESTAMP(3);
ALTER TABLE "Hauptzugang" ADD COLUMN "passwortGeaendertAm" TIMESTAMP(3);

-- "Passwort vergessen" auch für den Admin.
ALTER TABLE "Hauptzugang" ADD COLUMN "resetTokenHash" TEXT;
ALTER TABLE "Hauptzugang" ADD COLUMN "resetGueltigBis" TIMESTAMP(3);
ALTER TABLE "Hauptzugang" ADD COLUMN "resetAngefordertAm" TIMESTAMP(3);
