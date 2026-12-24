import type { BookDetail } from "@/lib/api-types";

export const chapters = [
  { id: "c1", title: "Static", order: 1, durationSec: 600 },
  { id: "c2", title: "Signal", order: 2, durationSec: 1800 },
  { id: "c3", title: "Noise", order: 3, durationSec: 0 },
];

export const detailFixture: BookDetail = {
  id: "book_signal",
  slug: "the-silent-signal",
  title: "The Silent Signal",
  authorName: "Ada Author",
  narrator: "Nora Narrator",
  coverUrl: "http://localhost:8333/covers/the-silent-signal.jpg",
  totalDurationSec: 3 * 3600 + 120,
  ratingAvg: 4.7,
  ratingCount: 1204,
  accessLevel: "FREE",
  description: "A radio operator hears something nobody else can.",
  language: "en",
  publishedYear: 1999,
  genres: [{ id: "g1", name: "Science Fiction", slug: "science-fiction" }],
  chapters,
};

export const manyChapters = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `c${i + 1}`, title: `Chapter title ${i + 1}`, order: i + 1, durationSec: 300 }));
