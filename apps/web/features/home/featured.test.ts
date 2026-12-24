import type { BookCard, ProgressItem } from "@audiobook/shared";
import { describe, expect, it } from "vitest";
import type { HomeData } from "@/lib/api-types";
import { bookFixture } from "@/test/fixtures/book";
import { featuredBooks } from "./featured";

const book = (n: number): BookCard => ({ ...bookFixture, id: `b${n}`, slug: `book-${n}`, title: `Book ${n}` });
const listening = (n: number, available = true) =>
  ({ book: book(n), chapterId: `c${n}`, positionSec: n * 10, available }) as ProgressItem;

const empty: HomeData = { continueListening: [], newReleases: [], topRated: [], genreRows: [] };
const releases: HomeData = { ...empty, newReleases: [1, 2, 3, 4, 5, 6, 7].map(book) };
const firstFive = [1, 2, 3, 4, 5].map((n) => ({ book: book(n) }));

describe("featuredBooks", () => {
  it("signed in with progress: only the first available book, with its place", () => {
    const data = { ...releases, continueListening: [listening(8, false), listening(9), listening(3)] };
    expect(featuredBooks(data, true)).toEqual([{ book: book(9), start: { chapterId: "c9", positionSec: 90 } }]);
  });

  it("signed in without a book to resume: the first 5 new releases", () => {
    expect(featuredBooks(releases, true)).toEqual(firstFive);
    expect(featuredBooks({ ...releases, continueListening: [listening(8, false)] }, true)).toEqual(firstFive);
  });

  it("signed out: the first 5 new releases, whatever continueListening says", () => {
    expect(featuredBooks({ ...releases, continueListening: [listening(9)] }, false)).toEqual(firstFive);
  });

  it("no data or an empty catalogue: nothing", () => {
    expect(featuredBooks(undefined, false)).toEqual([]);
    expect(featuredBooks(empty, true)).toEqual([]);
  });
});
