import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { http } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookDetail } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { detailFixture } from "./book-fixtures";

const h = vi.hoisted(() => ({ me: null as unknown, notFound: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: "a=1" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    h.notFound();
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/books/the-silent-signal",
}));
vi.mock("@/lib/server/session", () => ({ getServerMe: async () => h.me }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: vi.fn(), pending: false, pendingSlug: null }),
}));

import Page, { generateMetadata } from "@/app/(main)/books/[slug]/page";
import { BookView } from "./components/book-view";

const params = (slug = "the-silent-signal") => ({ params: Promise.resolve({ slug }) });

function serveBook(book: BookDetail | null, calls?: { n: number }) {
  server.use(
    http.get(`${API}/books/:slug`, () => {
      if (calls) calls.n += 1;
      return book ? ok({ book }) : fail(404, "Book not found", "BOOK_NOT_FOUND");
    }),
  );
}

function renderView(book: BookDetail) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(qk.books.detail(book.slug), book);
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  }
  return render(<BookView slug={book.slug} />, { wrapper: Wrapper });
}

beforeEach(() => {
  h.me = null;
  h.notFound.mockClear();
});

describe("book page server side", () => {
  it("metadata: title, description and the cover as the open graph image", async () => {
    serveBook(detailFixture);
    const meta = await generateMetadata(params());
    expect(meta.title).toBe("The Silent Signal by Ada Author");
    expect(meta.openGraph?.title).toBe("The Silent Signal by Ada Author · Earmark");
    expect(meta.openGraph?.images).toEqual([detailFixture.coverUrl]);
    expect(meta.description).toBe("A radio operator hears something nobody else can.");
  });

  it("metadata: the description is cut at 160 characters, and a missing one is replaced", async () => {
    serveBook({ ...detailFixture, description: "x".repeat(300) });
    expect((await generateMetadata(params())).description).toHaveLength(160);
    serveBook({ ...detailFixture, description: null });
    expect((await generateMetadata(params())).description).toBe("Listen to The Silent Signal by Ada Author on Earmark.");
  });

  it("a 404 calls notFound", async () => {
    serveBook(null);
    await expect(Page(params("nope"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.notFound).toHaveBeenCalled();
  });

  it("another API error is not a 404: it reaches the error boundary", async () => {
    server.use(http.get(`${API}/books/:slug`, () => fail(500, "boom")));
    await expect(Page(params())).rejects.toThrow("boom");
    expect(h.notFound).not.toHaveBeenCalled();
  });

  it("the page renders the book from the seeded cache without asking the API again", async () => {
    serveBook(detailFixture);
    const view = await Page(params());
    // React `cache()` is per request; outside one it does not memoize, so only the render matters here.
    server.use(http.get(`${API}/books/:slug`, () => fail(500, "client must not fetch")));
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })}>{view}</QueryClientProvider>);
    expect(await screen.findByRole("heading", { level: 1, name: "The Silent Signal" })).toBeInTheDocument();
  });
});

describe("hero", () => {
  it("renders the title, author, narrator, genre links and the strip", () => {
    renderView(detailFixture);
    expect(screen.getByRole("heading", { level: 1, name: "The Silent Signal" })).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "by Ada Author")).toBeInTheDocument();
    expect(
      screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "Narrated by Nora Narrator"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Science Fiction" })).toHaveAttribute("href", "/browse?genre=science-fiction");
    for (const label of ["Narrator", "Length", "Language", "Released", "Chapters"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    const strip = screen.getByText("Language").closest("div")!;
    expect(within(strip).getByText("English")).toBeInTheDocument();
    expect(screen.getByText("3 h 2 min")).toBeInTheDocument();
    expect(screen.getByText("1999")).toBeInTheDocument();
  });

  it("omits a null narrator and a null year, and shows no genre line without genres", () => {
    renderView({ ...detailFixture, narrator: null, publishedYear: null, genres: [] });
    expect(screen.queryByText(/Narrated by/)).not.toBeInTheDocument();
    expect(screen.queryByText("Narrator")).not.toBeInTheDocument();
    expect(screen.queryByText("Released")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Science Fiction" })).not.toBeInTheDocument();
  });

  it("shows 'No ratings yet' without ratings and the title as a fallback cover", () => {
    renderView({ ...detailFixture, ratingCount: 0, coverUrl: null });
    expect(screen.getByText("No ratings yet")).toBeInTheDocument();
    expect(screen.getByTestId("cover-fallback")).toBeInTheDocument();
  });
});
