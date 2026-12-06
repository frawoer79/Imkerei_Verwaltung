"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { bereichPflicht } from "@/lib/bereiche";
import { etikettenAblegen, etikettenLesen } from "@/lib/etikett-ablage";

// Etiketten nur aufheben, ohne zu drucken (Posten-Fenster "Nur speichern").
// Gedruckt wird später unter Dokumente -> Etiketten.
export async function etikettenSpeichern(json: string): Promise<{ anzahl: number }> {
  await bereichPflicht("lager");
  const etiketten = etikettenLesen(json);
  await etikettenAblegen(etiketten, false);
  revalidatePath("/dokumente", "layout");
  return { anzahl: etiketten.length };
}

export async function etikettenLoeschen(ids: string[]): Promise<void> {
  await bereichPflicht("lager");
  await prisma.etikett.deleteMany({ where: { id: { in: ids.slice(0, 500) } } });
  revalidatePath("/dokumente", "layout");
}
