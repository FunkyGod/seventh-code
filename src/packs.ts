import packA from "../data/packs/02-04.json" with { type: "json" };
import packB from "../data/packs/05-07.json" with { type: "json" };
import packC from "../data/packs/08-10.json" with { type: "json" };

export interface Scrap {
  kind: "photo" | "memo" | "clip";
  title: string;
  text: string;
}
export interface LevelPack {
  id: number;
  boardTitle: string;
  lead: string;
  papers: string[];
  clueSources: string[];
  scraps: Scrap[];
  mapping: { title: string; rows: [string, string][]; note?: string } | null;
  map: { title: string; labels: string[] } | null;
  timeline: {
    title: string;
    events: { time: string; label: string }[];
    note?: string;
  } | null;
  originalDoc: string;
  unlock: string;
  hook?: string;
  narrationLabel?: string;
  verdict?: string;
}

const raw = [
  ...(packA as { levels: LevelPack[] }).levels,
  ...(packB as { levels: LevelPack[] }).levels,
  ...(packC as { levels: LevelPack[] }).levels,
];

function cleanOriginalDoc(text: string, unlock: string): string {
  const cut = text.split("解锁：")[0].split("解锁:")[0].trim();
  if (cut.length >= 8) return cut;
  return unlock;
}

export const packs: Record<number, LevelPack> = Object.fromEntries(
  raw.map((p) => [
    p.id,
    {
      ...p,
      originalDoc: cleanOriginalDoc(p.originalDoc, p.unlock),
    },
  ]),
);

export function packFor(id: number): LevelPack | null {
  return packs[id] ?? null;
}
