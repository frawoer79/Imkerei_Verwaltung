-- Lesbare Kennung je Eimer (z.B. "FRÜ-2026-003"). Leer bei vorhandenen
-- Eimern: die App trägt sie beim nächsten Öffnen des Lagers nach.
ALTER TABLE "Eimer" ADD COLUMN "kennung" TEXT;
CREATE UNIQUE INDEX "Eimer_kennung_key" ON "Eimer"("kennung");

-- Eimer und Hobbocks werden ab jetzt immer einzeln geführt (der Schalter
-- "Eimer einzeln wiegen" entfällt). Spalte bleibt, damit nichts verloren geht.
UPDATE "Erzeugnistyp" SET "eimerEinzeln" = true;
