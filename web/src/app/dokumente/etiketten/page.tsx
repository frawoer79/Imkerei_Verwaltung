import { notFound } from "next/navigation";
import { Card } from "@/components/ui";
import { SeitenNavigation } from "@/components/seiten-navigation";
import { EtikettenAblage } from "@/components/etiketten-ablage";
import { abgeschalteteBereiche, bereichPflicht } from "@/lib/bereiche";
import { abgelegteEtiketten } from "@/lib/etikett-ablage";
import { etikettWahl } from "@/lib/lager";
import { etikettenLoeschen } from "@/lib/etikett-actions";

// Ordner "Etiketten" unter Dokumente: alle erstellten Etiketten für Gebinde.
// Hier wählt man aus, was (nochmal) gedruckt wird, und auf dem A4-Bogen, welche
// Plätze schon weg sind - so lassen sich angefangene Bögen aufbrauchen.
export default async function EtikettenOrdnerPage() {
  await bereichPflicht("dokumente");
  if ((await abgeschalteteBereiche()).includes("lager")) notFound();
  const [etiketten, wahl] = await Promise.all([abgelegteEtiketten(), etikettWahl()]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <SeitenNavigation className="mb-2" />
        <h1 className="text-2xl font-semibold tracking-tight">Etiketten</h1>
        <p className="text-sm text-muted">
          Etiketten für Eimer und Hobbocks aus dem Lager. Anhaken, was gedruckt werden soll.
        </p>
      </div>
      <Card>
        <EtikettenAblage etiketten={etiketten} format={wahl.format} loeschen={etikettenLoeschen} />
      </Card>
    </div>
  );
}
