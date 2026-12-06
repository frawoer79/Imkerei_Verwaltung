-- Bestätigte Konto-E-Mail für den Admin und bestätigte Helfer-Adressen.
ALTER TABLE "Hauptzugang" ADD COLUMN "email" TEXT;
ALTER TABLE "Hauptzugang" ADD COLUMN "emailBestaetigtAm" TIMESTAMP(3);
ALTER TABLE "Hauptzugang" ADD COLUMN "emailNeu" TEXT;
ALTER TABLE "Hauptzugang" ADD COLUMN "emailCodeHash" TEXT;
ALTER TABLE "Hauptzugang" ADD COLUMN "emailCodeGueltigBis" TIMESTAMP(3);
ALTER TABLE "Hauptzugang" ADD COLUMN "emailCodeVersuche" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Hauptzugang" ADD COLUMN "emailCodeGesendetAm" TIMESTAMP(3);

ALTER TABLE "Nutzer" ADD COLUMN "emailBestaetigtAm" TIMESTAMP(3);
ALTER TABLE "Nutzer" ADD COLUMN "emailTokenHash" TEXT;
ALTER TABLE "Nutzer" ADD COLUMN "emailTokenGueltigBis" TIMESTAMP(3);
CREATE UNIQUE INDEX "Nutzer_emailTokenHash_key" ON "Nutzer"("emailTokenHash");

-- Adressen, die der Admin bisher bei Helfern eingetragen hat, gelten weiter.
-- Nur neue oder geänderte Adressen müssen bestätigt werden.
UPDATE "Nutzer" SET "emailBestaetigtAm" = CURRENT_TIMESTAMP WHERE "email" IS NOT NULL;
