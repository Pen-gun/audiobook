import "dotenv/config";
import { auth } from "#src/lib/authHelper/auth";
import { prisma } from "#src/lib/prisma-helper";
import { seedAccessControl } from "./seed/access-control";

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

const books = [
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

async function ensureSuperAdmin() {
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set to seed");
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    await auth.api.signUpEmail({ body: { email, password, name: "Super Admin" } });
  }
  return prisma.user.update({
    where: { email },
    data: { isSuperAdmin: true, emailVerified: true },
  });
}

async function main() {
  console.log("Seeding database...");

  await seedAccessControl(prisma);
  console.log("  access control seeded");

  const admin = await ensureSuperAdmin();
  console.log(`  super admin: ${admin.email}`);

  for (const name of GENRES) {
    await prisma.genre.upsert({
      where: { slug: slugify(name) },
      update: { name },
      create: { name, slug: slugify(name) },
    });
  }
  console.log(`  ${GENRES.length} genres`);

  for (const { chapters, genres, ...book } of books) {
    const slug = slugify(book.title);
    const data = {
      ...book,
      slug,
      ownerId: admin.id,
      status: "PUBLISHED" as const,
      totalDurationSec: chapters.reduce((sum, c) => sum + c.durationSec, 0),
    };
    // Re-running replaces the sample book so chapters/genres stay in sync.
    await prisma.book.deleteMany({ where: { slug } });
    const created = await prisma.book.create({
      data: {
        ...data,
        chapters: {
          create: chapters.map((c) => ({ ...c, externalAudioUrl: SAMPLE_MP3 })),
        },
        genres: {
          create: genres.map((name) => ({ genre: { connect: { slug: slugify(name) } } })),
        },
      },
      include: { chapters: true },
    });
    console.log(`  ${created.title} (${created.chapters.length} chapters)`);
  }

  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
