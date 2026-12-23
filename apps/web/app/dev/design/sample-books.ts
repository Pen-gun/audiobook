import type { BookCard } from "@audiobook/shared";

const base = { coverUrl: null, accessLevel: "FREE", narrator: null } as const;

// 200 characters exactly.
const longTitle =
  "An Exceptionally Long Title That Keeps Going: Being a Complete and Faithful Account of the Voyages, Misfortunes, Discoveries and Reconciliations of a Traveller Across Many Lands and Seas Besides";

export const sampleBooks: BookCard[] = [
  { ...base, id: "b1", slug: "the-count-of-monte-cristo", title: "The Count of Monte Cristo", authorName: "Alexandre Dumas", narrator: "Bill Homewood", totalDurationSec: 169200, ratingAvg: 4.8, ratingCount: 2310 },
  { ...base, id: "b2", slug: "pride-and-prejudice", title: "Pride and Prejudice", authorName: "Jane Austen", narrator: "Elizabeth Klett", totalDurationSec: 40320, ratingAvg: 4.6, ratingCount: 1890, accessLevel: "PREMIUM" },
  { ...base, id: "b3", slug: "moby-dick", title: "Moby-Dick", authorName: "Herman Melville", narrator: "William Hootkins", totalDurationSec: 75720, ratingAvg: 4.7, ratingCount: 1204 },
  { ...base, id: "b4", slug: "frankenstein", title: "Frankenstein", authorName: "Mary Shelley", narrator: "Anna Simon", totalDurationSec: 30600, ratingAvg: 0, ratingCount: 0 },
  { ...base, id: "b5", slug: "the-odyssey", title: "The Odyssey", authorName: "Homer", narrator: "Ian Richardson", totalDurationSec: 45000, ratingAvg: 4.4, ratingCount: 640 },
  { ...base, id: "b6", slug: "middlemarch", title: "Middlemarch", authorName: "George Eliot", narrator: "Juliet Stevenson", totalDurationSec: 104400, ratingAvg: 4.5, ratingCount: 377 },
  { ...base, id: "b7", slug: "a-very-long-title", title: longTitle, authorName: "A. Very-Long-Hyphenated-Author-Name Of Considerable Length", totalDurationSec: 3600, ratingAvg: 3.9, ratingCount: 12 },
  { ...base, id: "b8", slug: "emma", title: "Emma", authorName: "Jane Austen", totalDurationSec: 0, ratingAvg: 4, ratingCount: 3 },
];

export const sampleProgress: (number | undefined)[] = [0.42, undefined, 0.85, 0, undefined, 0.1, 0.6, 1];
