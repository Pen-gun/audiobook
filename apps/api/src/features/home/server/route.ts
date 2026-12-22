import { Hono } from "hono";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { optionalAuthMiddleware } from "#src/lib/authHelper/auth-middleware";
import { getHome } from "../service";

const app = new Hono().get("/", optionalAuthMiddleware, async (c) => {
  const session = c.get("session");
  return apiJson(c, await getHome(session?.user.id ?? null));
});

export default app;
