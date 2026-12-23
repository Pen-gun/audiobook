import "server-only";
import type { Me } from "../api-types";
import { serverFetchApi } from "./fetch-api";

/** The signed-in user, or null. Never throws: any failure renders the signed-out variant. */
export async function getServerMe(): Promise<Me | null> {
  try {
    return await serverFetchApi<Me>("/api/me");
  } catch {
    return null;
  }
}
