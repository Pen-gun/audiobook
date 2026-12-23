import "server-only";
import { headers } from "next/headers";
import { ApiError } from "../api-error";
import { API_URL } from "../env";

/**
 * Server-side fetch of any API path. Forwards the request's cookie, never caches,
 * unwraps the envelope and throws ApiError on failure.
 */
export async function serverFetchApi<T>(path: string): Promise<T> {
  const cookie = (await headers()).get("cookie");
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      headers: cookie ? { cookie } : {},
      cache: "no-store",
    });
  } catch {
    throw new ApiError("You seem to be offline. Check your connection and try again.", 0);
  }
  const json = (await res.json().catch(() => null)) as { data?: T; message?: string; code?: string } | null;
  if (!res.ok) throw new ApiError(json?.message ?? "Something went wrong", res.status, json?.code);
  return json?.data as T;
}
