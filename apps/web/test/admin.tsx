import type { AdminUser, Me, Permissions } from "@audiobook/shared";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { http, type RequestHandler } from "msw";
import { withNuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactElement, ReactNode } from "react";
import { makeQueryClient } from "@/lib/query-client";
import { qk } from "@/lib/query-keys";
import { API, ok } from "./msw/envelope";
import { server } from "./msw/server";

export const adminMe: Me = {
  user: { id: "admin", name: "Paras L", email: "admin@e2e.test", image: null, emailVerified: true, isSuperAdmin: false },
  roles: [],
};

export const userFixture: AdminUser = {
  id: "u1",
  name: "Ada Listener",
  email: "listener@e2e.test",
  image: null,
  emailVerified: true,
  isSuperAdmin: false,
  bannedAt: null,
  createdAt: "2026-12-12T10:00:00.000Z",
  roles: [{ id: "r1", key: "listener", name: "Listener" }],
};

const SUPER: Permissions = { isSuperAdmin: true, permissions: [] };

/**
 * Renders an admin view as the signed-in `me` with `permissions`, on the app's real query client (so the
 * global error toasts behave as they do in the app). `url` is the query string; `updates` records URL changes.
 * `calls.permissions` counts the requests for the caller's own permissions, answered with `access.permissions`.
 */
export function renderAdmin(
  ui: ReactElement,
  {
    me = adminMe,
    permissions = SUPER,
    url = "",
    handlers = [],
    seed,
  }: {
    me?: Me;
    permissions?: Permissions;
    url?: string;
    /** Answer instead of the defaults from the first request on. */
    handlers?: RequestHandler[];
    /** Fills the cache before the first render. */
    seed?: (qc: QueryClient) => void;
  } = {},
) {
  const access = { permissions };
  const calls = { permissions: 0 };
  server.use(
    http.get(`${API}/me`, () => ok(me)),
    http.get(`${API}/me/permissions`, () => {
      calls.permissions += 1;
      return ok(access.permissions);
    }),
  );
  server.use(...handlers);
  const qc = makeQueryClient({ onBanned: () => {}, retryDelay: 1 });
  qc.setQueryData(qk.me, me);
  qc.setQueryData(qk.permissions, permissions);
  seed?.(qc);
  const updates: UrlUpdateEvent[] = [];
  const Nuqs = withNuqsTestingAdapter({ searchParams: url, hasMemory: true, onUrlUpdate: (e) => updates.push(e) });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <Nuqs>{children}</Nuqs>
    </QueryClientProvider>
  );
  return { qc, updates, access, calls, ...render(ui, { wrapper }) };
}
