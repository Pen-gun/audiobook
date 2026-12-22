import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const books = [
  {
    title: "The Silent Signal",
    author: "Maya Ellison",
    description: "A cryptographer races to decode a message from deep space.",
    coverImageUrl: "https://picsum.photos/seed/silent-signal/400/600",
    chapters: [
      { title: "Static", order: 1, durationSec: 1320 },
      { title: "First Contact", order: 2, durationSec: 1580 },
      { title: "The Pattern", order: 3, durationSec: 1440 },
    ],
  },
  {
    title: "Harbor Lights",
    author: "Declan Rourke",
    description: "A small-town mystery unravels over one long winter.",
    coverImageUrl: "https://picsum.photos/seed/harbor-lights/400/600",
    chapters: [
      { title: "The Arrival", order: 1, durationSec: 1200 },
      { title: "Low Tide", order: 2, durationSec: 1650 },
    ],
  },
  {
    title: "Roots & Circuits",
    author: "Priya Nair",
    description: "How nature and technology quietly shape each other.",
    coverImageUrl: "https://picsum.photos/seed/roots-circuits/400/600",
    chapters: [
      { title: "Seeds", order: 1, durationSec: 990 },
      { title: "Wires", order: 2, durationSec: 1110 },
      { title: "Symbiosis", order: 3, durationSec: 1275 },
      { title: "Bloom", order: 4, durationSec: 1380 },
    ],
  },
];

async function main() {
  console.log("🌱 Seeding database...");

  // Idempotent-ish reset of app content so re-running the seed is safe.
  // (Chapters cascade-delete with their book.)
  await prisma.book.deleteMany();

  for (const { chapters, ...book } of books) {
    const created = await prisma.book.create({
      data: {
        ...book,
        chapters: {
          create: chapters.map((chapter) => ({
            ...chapter,
            audioUrl: `https://example.com/audio/${book.title
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")}/${chapter.order}.mp3`,
          })),
        },
      },
      include: { chapters: true },
    });
    console.log(`  • ${created.title} (${created.chapters.length} chapters)`);
  }

  console.log("✅ Seed complete.");
}

main()
  .catch((error) => {
    console.error("❌ Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
