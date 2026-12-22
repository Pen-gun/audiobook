import app from "#src/app";

export async function request(
  path: string,
  init: { method?: string; json?: unknown; cookie?: string } = {}
): Promise<{ status: number; body: any; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (init.json !== undefined) {
    headers["Content-Type"] = "application/json";
    headers["Origin"] = "http://localhost:3001";
  }
  if (init.cookie) headers["Cookie"] = init.cookie;

  const res = await app.request(path, {
    method: init.method ?? "GET",
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
  });

  const text = await res.text();
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body, headers: res.headers };
}
