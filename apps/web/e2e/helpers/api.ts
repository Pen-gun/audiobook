import { test, type APIRequestContext, type Page } from "@playwright/test";
import { API_URL } from "../../lib/env";
import { isApiReachable } from "./auth";

export const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

/** Skips the running test when the API is unreachable and CI is unset (CI must fail loudly instead). */
export async function skipUnlessApi(source: Page | APIRequestContext) {
  test.skip(!(await isApiReachable(source)) && !process.env.CI, API_DOWN);
}
