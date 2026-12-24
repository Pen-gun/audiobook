import type { AppType } from "@audiobook/api/src/app";
import { hc } from "hono/client";
import { API_URL } from "./env";

export const client = hc<AppType>(API_URL, {
  // no-store: on Back the browser may answer fetches from its HTTP cache without asking the server, which
  // would bring back a signed-out user's data.
  fetch: (input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, { ...init, credentials: "include", cache: "no-store" }),
});
