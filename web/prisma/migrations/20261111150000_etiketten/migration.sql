-- Etiketten für Gebinde: gemerkte Feldwahl und Größe (leer = Standard).
ALTER TABLE "Lagereinstellung" ADD COLUMN "etikettFelder" TEXT;
ALTER TABLE "Lagereinstellung" ADD COLUMN "etikettFormat" TEXT;
