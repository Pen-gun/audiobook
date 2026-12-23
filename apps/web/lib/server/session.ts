import "server-only";
import { cache } from "react";
import type { Me, Permissions } from "../api-types";
import { serverFetchApi } from "./fetch-api";

/**
 * The signed-in user, or null. Never throws: any failure renders the signed-out variant.
 * Caveat: a 5xx or network failure is indistinguishable from signed out, so a signed-in user
 * can briefly see the signed-out UI during an API outage.
 */
export const getServerMe = cache(async function getServerMe(): Promise<Me | null> {
  try {
    return await serverFetchApi<Me>("/api/me");
  } catch {
    return null;
  }
});

/** The caller's permissions, or null. Never throws. */
export const getServerPermissions = cache(async function getServerPermissions(): Promise<Permissions | null> {
  try {
    return await serverFetchApi<Permissions>("/api/me/permissions");
  } catch {
    return null;
  }
});
