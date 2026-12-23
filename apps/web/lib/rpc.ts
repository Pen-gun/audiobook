import type { AppType } from "@audiobook/api/src/app";
import { hc } from "hono/client";
import { API_URL } from "./env";

export const client = hc<AppType>(API_URL, {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, credentials: "include" }),
});
