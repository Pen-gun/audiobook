import type { PermissionKey } from "./access/permissions.js";
import type { AccessLevel, BookSource, BookStatus, ImportStatus } from "./enums.js";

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

// Response DTOs: the JSON the API puts in `data`. Timestamps are ISO 8601 strings.

export type Me = {
  user: { id: string; name: string; email: string; image: string | null; emailVerified: boolean; isSuperAdmin: boolean };
  roles: { key: string; name: string }[];
};

export type Permissions = { isSuperAdmin: boolean; permissions: PermissionKey[] };

export type ReviewDto = {
  id: string;
  rating: number;
  body: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; image: string | null };
};

export type LibraryItemDto = { book: BookCard; addedAt: string; available: boolean };

export type Bookmark = {
  id: string;
  userId: string;
  bookId: string;
  chapterId: string;
  positionSec: number;
  note: string | null;
  createdAt: string;
};

export type ProgressRow = {
  id: string;
  userId: string;
  bookId: string;
  chapterId: string;
  positionSec: number;
  completedAt: string | null;
  updatedAt: string;
};

export type StreamUrl = { url: string; expiresAt: string | null };

export type Genre = { id: string; name: string; slug: string; bookCount: number };

export type HomeData = {
  continueListening: ProgressItem[];
  newReleases: BookCard[];
  topRated: BookCard[];
  genreRows: { genre: { id: string; name: string; slug: string }; books: BookCard[] }[];
};

export type AdminChapter = {
  id: string;
  bookId: string;
  title: string;
  order: number;
  audioKey: string | null;
  externalAudioUrl: string | null;
  durationSec: number;
};

export type AdminBook = {
  id: string;
  slug: string;
  title: string;
  authorName: string;
  narrator: string | null;
  description: string | null;
  language: string;
  publishedYear: number | null;
  coverKey: string | null;
  coverUrl: string | null;
  totalDurationSec: number;
  ownerId: string;
  owner: { id: string; name: string };
  source: BookSource;
  sourceExternalId: string | null;
  status: BookStatus;
  accessLevel: AccessLevel;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
  genres: { id: string; name: string; slug: string }[];
  chapters: AdminChapter[];
};

export type AdminBookListItem = Omit<AdminBook, "chapters" | "genres" | "owner"> & { chapterCount: number };

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  emailVerified: boolean;
  isSuperAdmin: boolean;
  bannedAt: string | null;
  createdAt: string;
  roles: { id: string; key: string; name: string }[];
};

export type AdminRole = {
  id: string;
  key: string;
  name: string;
  isSystem: boolean;
  permissionKeys: PermissionKey[];
  userCount: number;
};

export type PermissionInfo = { key: PermissionKey; description: string };

export type LibrivoxSearchResult = {
  externalId: string;
  title: string;
  authors: string;
  language: string;
  totalTimeSecs: number;
  sectionCount: number;
  alreadyImported: boolean;
};

export type ImportJob = {
  id: string;
  source: BookSource;
  externalId: string;
  /** Becomes required (`string | null`) once the DB column lands (S0 Task 3). */
  title?: string | null;
  status: ImportStatus;
  copyToStorage: boolean;
  error: string | null;
  bookId: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
};

export type PresignResult = { key: string; uploadUrl: string; expiresAt: string };
