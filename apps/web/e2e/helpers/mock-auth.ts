import type { Page } from "@playwright/test";

/**
 * Answers a Better Auth endpoint with a fixed status. The browser calls the API cross-origin, so the
 * response needs CORS headers and the preflight an answer; the origin is derived from `baseURL`.
 * Returns the JSON bodies of the POSTs it served, so a test can assert what was sent.
 */
export async function mockAuthEndpoint(
  page: Page,
  baseURL: string,
  endpoint: RegExp,
  status: number,
  body: object = { status: true },
): Promise<unknown[]> {
  const cors = {
    "access-control-allow-origin": new URL(baseURL).origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "POST, OPTIONS",
  };
  const sent: unknown[] = [];
  await page.route(endpoint, (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    sent.push(request.postDataJSON());
    return route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  });
  return sent;
}
