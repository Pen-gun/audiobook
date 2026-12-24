import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { http, type RequestHandler } from "msw";
import { vi } from "vitest";
import { SignUpGate } from "@/features/auth/components/sign-up-gate";
import type { BookDetail, Me } from "@/lib/api-types";
import { makeQueryClient } from "@/lib/query-client";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { detailFixture } from "./book-fixtures";
import { BookView } from "./components/book-view";

export const listener: Me = {
  user: { id: "u1", name: "Ada Listener", email: "ada@e2e.test", image: null, emailVerified: true, isSuperAdmin: false },
  roles: [],
};

type Options = {
  book?: BookDetail;
  me?: Me | null;
  permissions?: string[];
  handlers?: RequestHandler[];
};

/** The book page as a listener (or a visitor) sees it: a real query client, the sign-up gate, and API mocks. */
export function renderBook({ book = detailFixture, me = null, permissions = [], handlers = [] }: Options = {}) {
  const qc: QueryClient = makeQueryClient({ onBanned: vi.fn(), retryDelay: 0 });
  qc.setQueryData(qk.books.detail(book.slug), book);
  qc.setQueryData(qk.me, me);
  server.use(
    http.get(`${API}/me`, () => (me ? ok(me) : fail(401, "Unauthorized"))),
    http.get(`${API}/me/permissions`, () => ok({ isSuperAdmin: false, permissions })),
    ...handlers,
    // Quiet defaults, after the test's own handlers.
    http.get(`${API}/books/:slug`, () => ok({ book })),
    http.get(`${API}/reviews`, () => ok({ items: [], nextCursor: null })),
    http.get(`${API}/reviews/mine/:id`, () => ok({ review: null })),
  );
  const view = render(
    <QueryClientProvider client={qc}>
      <BookView slug={book.slug} />
      <SignUpGate />
    </QueryClientProvider>,
  );
  return { qc, ...view };
}
