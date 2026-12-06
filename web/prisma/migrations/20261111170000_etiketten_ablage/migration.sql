-- Erstellte Etiketten aufheben (Dokumente -> Etiketten). Nur eine neue Tabelle.
CREATE TABLE "Etikett" (
    "id" TEXT NOT NULL,
    "titel" TEXT NOT NULL,
    "zeilen" JSONB NOT NULL,
    "code" TEXT,
    "gebinde" TEXT,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gedrucktAm" TIMESTAMP(3),

    CONSTRAINT "Etikett_pkey" PRIMARY KEY ("id")
);
