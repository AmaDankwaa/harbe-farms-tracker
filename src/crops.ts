export type Crop = {
  id: string;
  name: string;
  emoji: string;
};

export const DEFAULT_CROPS: Crop[] = [
  { id: "lettuce", name: "Lettuce", emoji: "🥬" },
  { id: "kale", name: "Kale", emoji: "🥗" },
];

export const NEW_CROP_EMOJI = "🌱";

const DEFAULT_IDS = new Set(DEFAULT_CROPS.map((crop) => crop.id));

export function isDefaultCrop(id: string): boolean {
  return DEFAULT_IDS.has(id);
}

export function slugifyCropName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "crop";
}

export function uniqueCropId(name: string, crops: Crop[]): string {
  const base = slugifyCropName(name);
  const taken = new Set(crops.map((crop) => crop.id));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export function findCrop(crops: Crop[], id: string | null): Crop | null {
  if (!id) return null;
  return crops.find((crop) => crop.id === id) ?? null;
}
