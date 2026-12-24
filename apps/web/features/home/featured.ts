import type { BookCard } from "@audiobook/shared";
import type { HomeData } from "@/lib/api-types";
import type { Start } from "./components/catalogue-rows";

/** A book in the hero. `start` is where a signed-in listener left off. */
export type Featured = { book: BookCard; start?: Start };

const MAX_FEATURED = 5;

/** The hero's books: the listener's most recent unfinished book, or the newest releases when there is none. */
export function featuredBooks(data: HomeData | undefined, signedIn: boolean): Featured[] {
  if (!data) return [];
  const unfinished = signedIn ? data.continueListening.find((item) => item.available) : undefined;
  if (unfinished) {
    const { book, chapterId, positionSec } = unfinished;
    return [{ book, start: { chapterId, positionSec } }];
  }
  return data.newReleases.slice(0, MAX_FEATURED).map((book) => ({ book }));
}
