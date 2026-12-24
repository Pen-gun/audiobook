import { ApiError } from "./api-error";

/** The `data` of the `success: true` member of a response's JSON body (hono ClientResponse). */
type SuccessData<R> = R extends { json(): Promise<infer B> }
  ? 0 extends 1 & B
    ? unknown // `any` body (a plain Response): don't pretend to know the shape
    : Extract<B, { success: true; data: unknown }>["data"]
  : never;

const GENERIC = "Something went wrong";
export const OFFLINE = "You seem to be offline. Check your connection and try again.";

async function settle(resOrPromise: Response | Promise<Response>): Promise<Response> {
  try {
    return await resOrPromise;
  } catch {
    throw new ApiError(OFFLINE, 0);
  }
}

async function readJson(res: Response): Promise<{ data?: unknown; message?: string; code?: string } | null> {
  try {
    const json: unknown = await res.json();
    return json && typeof json === "object" ? (json as { data?: unknown; message?: string; code?: string }) : null;
  } catch {
    return null;
  }
}

function toError(res: Response, json: Awaited<ReturnType<typeof readJson>>) {
  return new ApiError(json?.message ?? GENERIC, res.status, json?.code);
}

export async function unwrap<R extends { json(): Promise<unknown> }>(
  resOrPromise: R | Promise<R>,
): Promise<SuccessData<R>>;
export async function unwrap<T>(resOrPromise: Response | Promise<Response>): Promise<T>;
export async function unwrap(resOrPromise: Response | Promise<Response>): Promise<unknown> {
  const res = await settle(resOrPromise);
  const json = await readJson(res);
  if (!res.ok) throw toError(res, json);
  return json?.data;
}

export async function unwrapVoid(resOrPromise: Response | Promise<Response>): Promise<void> {
  const res = await settle(resOrPromise);
  if (res.ok) return;
  throw toError(res, await readJson(res));
}
