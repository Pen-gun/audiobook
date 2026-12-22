import type { PrismaClient } from "#generated/prisma/client";

// Public-domain LibriVox recording hosted on archive.org (Sun Tzu, The Art of War).
const SAMPLE_MP3 =
  "https://archive.org/download/art_of_war_librivox/art_of_war_01-02_sun_tzu.mp3";

const GENRES = [
  "Fantasy",
  "Mystery",
  "Science Fiction",
  "Non-fiction",
  "Biography",
  "Self-help",
  "History",
  "Romance",
];

const DEMO_BOOKS = [
  {
    title: "The Silent Signal",
    authorName: "Maya Ellison",
    description: "A cryptographer races to decode a message from deep space.",
    coverKey: null,
    genres: ["Science Fiction", "Mystery"],
    chapters: [
      { title: "Static", order: 1, durationSec: 1320 },
      { title: "First Contact", order: 2, durationSec: 1580 },
      { title: "The Pattern", order: 3, durationSec: 1440 },
    ],
  },
  {
    title: "Harbor Lights",
    authorName: "Declan Rourke",
    description: "A small-town mystery unravels over one long winter.",
    coverKey: null,
    genres: ["Mystery"],
    chapters: [
      { title: "The Arrival", order: 1, durationSec: 1200 },
      { title: "Low Tide", order: 2, durationSec: 1650 },
    ],
  },
  {
    title: "Roots & Circuits",
    authorName: "Priya Nair",
    description: "How nature and technology quietly shape each other.",
    coverKey: null,
    genres: ["Non-fiction"],
    chapters: [
      { title: "Seeds", order: 1, durationSec: 990 },
      { title: "Wires", order: 2, durationSec: 1110 },
      { title: "Symbiosis", order: 3, durationSec: 1275 },
      { title: "Bloom", order: 4, durationSec: 1380 },
    ],
  },
];

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export async function seedGenres(prisma: PrismaClient): Promise<number> {
  for (const name of GENRES) {
    await prisma.genre.upsert({
      where: { slug: slugify(name) },
      update: { name },
      create: { name, slug: slugify(name) },
    });
  }
  return GENRES.length;
}

/** Demo books are skipped in production unless SEED_DEMO=1. */
export function shouldSeedDemo(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV !== "production" || env.SEED_DEMO === "1";
}

/**
 * Creates each demo book only when no book has its slug yet. Never deletes or
 * rewrites existing books, so listeners' progress, reviews and library entries
 * on them survive a re-run. Returns the titles it created.
 */
export async function seedDemoBooks(prisma: PrismaClient, ownerId: string): Promise<string[]> {
  const created: string[] = [];
  for (const { chapters, genres, ...book } of DEMO_BOOKS) {
    const slug = slugify(book.title);
    if (await prisma.book.findUnique({ where: { slug }, select: { id: true } })) continue;
    try {
      const row = await prisma.book.create({
        data: {
          ...book,
          slug,
          ownerId,
          status: "PUBLISHED",
          totalDurationSec: chapters.reduce((sum, c) => sum + c.durationSec, 0),
          chapters: { create: chapters.map((c) => ({ ...c, externalAudioUrl: SAMPLE_MP3 })) },
          genres: { create: genres.map((name) => ({ genre: { connect: { slug: slugify(name) } } })) },
        },
        include: { chapters: true },
      });
      created.push(`${row.title} (${row.chapters.length} chapters)`);
    } catch (err) {
      // A concurrent run created it first: that is fine.
      if ((err as { code?: string }).code === "P2002") continue;
      throw err;
    }
  }
  return created;
}
