const sceneFiles = import.meta.glob("./assets/level-*-scene.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
const originalFiles = import.meta.glob("./assets/level-*-original.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
const wallFiles = import.meta.glob("./assets/level-*-wall.svg", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const key = (id: number, kind: "scene" | "original" | "wall") =>
  `./assets/level-${String(id).padStart(2, "0")}-${kind}.svg`;

export function sceneFor(id: number): string | undefined {
  return sceneFiles[key(id, "scene")];
}
export function originalFor(id: number): string | undefined {
  return originalFiles[key(id, "original")];
}
export function wallFor(id: number): string | undefined {
  return wallFiles[key(id, "wall")];
}
