import { APIError } from "better-auth/api";

export const MAX_NAME_LENGTH = 100;

// Avatars come only from Google sign-in; the app has no avatar upload. Any other URL
// would make every viewer's browser fetch from a host the user picked (IP tracking).
const ALLOWED_IMAGE_HOST = /(^|\.)googleusercontent\.com$/i;

function isAllowedImage(image: unknown): boolean {
  if (image === null || image === undefined) return true;
  if (typeof image !== "string" || image.length > 2048) return false;
  try {
    const url = new URL(image);
    return url.protocol === "https:" && ALLOWED_IMAGE_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

/** Throws a 400 when the user-controlled profile fields of a create/update are out of bounds. */
export function assertValidProfile(data: { name?: unknown; image?: unknown }): void {
  if (data.name !== undefined && (typeof data.name !== "string" || data.name.length > MAX_NAME_LENGTH)) {
    throw new APIError("BAD_REQUEST", {
      message: `Name must be at most ${MAX_NAME_LENGTH} characters`,
      code: "INVALID_NAME",
    });
  }
  if (!isAllowedImage(data.image)) {
    throw new APIError("BAD_REQUEST", { message: "Image URL is not allowed", code: "INVALID_IMAGE" });
  }
}
