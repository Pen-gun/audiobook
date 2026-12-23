import { API_URL } from "./env";

/** Fire-and-forget PUT that survives page unload. sendBeacon can't send PUT. */
export function keepalivePut(path: string, body: unknown): void {
  void fetch(`${API_URL}${path}`, {
    method: "PUT",
    keepalive: true,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {});
}
