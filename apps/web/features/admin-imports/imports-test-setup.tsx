import type { ImportJob, LibrivoxSearchResult, Paginated } from "@audiobook/shared";
import { delay, http, type RequestHandler } from "msw";
import { Toaster } from "sonner";
import { renderAdmin } from "@/test/admin";
import { API, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { ImportsView } from "./components/imports-view";

// Shared by the imports tests. Each test file mocks next/navigation itself.

export const result = (over: Partial<LibrivoxSearchResult> = {}): LibrivoxSearchResult => ({
  externalId: "4711",
  title: "The Count of Monte Cristo",
  authors: "Alexandre Dumas",
  language: "English",
  totalTimeSecs: 169_320,
  sectionCount: 117,
  alreadyImported: false,
  ...over,
});

export const job = (over: Partial<ImportJob> = {}): ImportJob => ({
  id: "j1",
  source: "LIBRIVOX",
  externalId: "4711",
  title: null,
  status: "QUEUED",
  copyToStorage: false,
  error: null,
  bookId: null,
  createdById: "admin",
  createdAt: "2026-12-24T09:05:00.000Z",
  updatedAt: "2026-12-24T09:05:00.000Z",
  ...over,
});

type Options = Parameters<typeof renderAdmin>[1] & {
  results?: LibrivoxSearchResult[];
  jobs?: ImportJob[];
  handlers?: RequestHandler[];
};

/** The imports page on a small in-memory API. `handlers` answer instead of it from the first request on. */
export function setup({ results = [result()], jobs = [], handlers = [], ...options }: Options = {}) {
  const db = { jobs };
  const searches: string[] = [];
  const started: unknown[] = [];
  const reads = { jobs: 0 };
  server.use(
    http.get(`${API}/admin/imports/search`, ({ request }) => {
      searches.push(new URL(request.url).searchParams.get("q")!);
      return ok({ results });
    }),
    http.get(`${API}/admin/imports`, () => {
      reads.jobs += 1;
      return ok<Paginated<ImportJob>>({ items: db.jobs, nextCursor: null });
    }),
    http.post(`${API}/admin/imports`, async ({ request }) => {
      const body = (await request.json()) as { externalId: string; copyToStorage: boolean };
      started.push(body);
      await delay(60); // long enough to see the pending state
      const created = job({ id: `job-${body.externalId}`, ...body });
      db.jobs = [created, ...db.jobs];
      return ok({ job: created }, 201);
    }),
  );
  server.use(...handlers);
  const view = renderAdmin(
    <>
      <ImportsView />
      <Toaster />
    </>,
    options,
  );
  return { db, searches, started, reads, ...view };
}
