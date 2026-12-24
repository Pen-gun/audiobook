export type CoverPalette = { background: string; foreground: string; accent: string };

/** Paperback colours: rich but slightly muted. `foreground` is AA text on `background`; `accent` only draws the motif. */
export const coverPalettes: readonly CoverPalette[] = [
  { background: "#1f4a3d", foreground: "#f6ecd8", accent: "#dba549" }, // forest, brass
  { background: "#a2472d", foreground: "#fdf1e0", accent: "#f0b98a" }, // terracotta, apricot
  { background: "#dba640", foreground: "#2c1d10", accent: "#a5401f" }, // ochre, brick
  { background: "#4b2540", foreground: "#f8e9de", accent: "#dc806a" }, // aubergine, coral
  { background: "#22385a", foreground: "#f5ecda", accent: "#d9935a" }, // ink, copper
  { background: "#dba18b", foreground: "#3b1a18", accent: "#8a2f2c" }, // clay pink, wine
  { background: "#6d2228", foreground: "#fae9d5", accent: "#dc9a55" }, // oxblood, amber
  { background: "#5a5a2c", foreground: "#f9f1da", accent: "#d6bd62" }, // olive, straw
  { background: "#1f5b62", foreground: "#f6ecda", accent: "#e8a57c" }, // teal, peach
  { background: "#a9b78f", foreground: "#1f2c1d", accent: "#476444" }, // sage, moss
  { background: "#5c3522", foreground: "#f9ead6", accent: "#d98c4e" }, // chestnut, tan
  { background: "#744559", foreground: "#fbebe3", accent: "#e7b79b" }, // mulberry, blush
];

export const coverMotifs = ["sun", "arches", "waves", "petals"] as const;
export type CoverMotif = (typeof coverMotifs)[number];

/** FNV-1a: the same text always gives the same number, on the server and in the browser. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** The colours of a book without art. Seed it with the title, so the book looks the same everywhere. */
export function coverPalette(seed: string): CoverPalette {
  return coverPalettes[hash(seed) % coverPalettes.length]!;
}

/** The drawing on a book without art. It uses other bits of the hash, so every motif meets every palette. */
export function coverMotif(seed: string): CoverMotif {
  return coverMotifs[(hash(seed) >>> 16) % coverMotifs.length]!;
}
