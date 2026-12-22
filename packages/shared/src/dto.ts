import type { AccessLevel } from "./enums.js";

export type BookCard = {
  id: string;
  slug: string;
  title: string;
  authorName: string;
  narrator: string | null;
  coverUrl: string | null;
  totalDurationSec: number;
  ratingAvg: number;
  ratingCount: number;
  accessLevel: AccessLevel;
};

export type ChapterPublic = {
  id: string;
  title: string;
  order: number;
  durationSec: number;
};

export type BookDetail = BookCard & {
  description: string | null;
  language: string;
  publishedYear: number | null;
  genres: { id: string; name: string; slug: string }[];
  chapters: ChapterPublic[];
};

export type Paginated<T> = { items: T[]; nextCursor: string | null };

export type ProgressItem = {
  book: BookCard;
  chapterId: string;
  positionSec: number;
  completedAt: string | null;
  updatedAt: string;
  available: boolean;
};
