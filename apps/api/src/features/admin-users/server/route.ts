import { paginationQuery, setUserRolesBody } from "@audiobook/shared";
import { Hono } from "hono";
import { z } from "zod";
import { requirePermission } from "#src/features/access-control/middleware";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { auditLog } from "#src/lib/log";
import { UserServiceError, banUser, getUser, listUsers, setUserRoles, unbanUser } from "../service";

const listQuery = paginationQuery.extend({ q: z.string().optional() });

const fail = (c: Parameters<typeof apiJson>[0], err: unknown) => {
  if (err instanceof UserServiceError) return apiJson(c, { error: err.message, code: err.code }, err.status);
  throw err;
};

const app = new Hono()
  .get("/", requirePermission("user:read"), zValidator("query", listQuery), async (c) =>
    apiJson(c, await listUsers(c.req.valid("query"))),
  )
  .get("/:id", requirePermission("user:read"), async (c) => {
    const user = await getUser(c.req.param("id"));
    if (!user) return apiJson(c, { error: "User not found", code: "USER_NOT_FOUND" } as const, 404);
    return apiJson(c, { user });
  })
  .put("/:id/roles", requirePermission("role:manage"), zValidator("json", setUserRolesBody), async (c) => {
    try {
      const user = await setUserRoles(c.get("access"), c.req.param("id"), c.req.valid("json").roleIds);
      auditLog(c, "user.roles_set", { targetId: user.id, roleIds: user.roles.map((r) => r.id) });
      return apiJson(c, { user });
    } catch (err) {
      return fail(c, err);
    }
  })
  .post("/:id/ban", requirePermission("user:ban"), async (c) => {
    try {
      const user = await banUser(c.get("session").user.id, c.req.param("id"));
      auditLog(c, "user.banned", { targetId: user.id, bannedAt: user.bannedAt });
      return apiJson(c, { user });
    } catch (err) {
      return fail(c, err);
    }
  })
  .post("/:id/unban", requirePermission("user:ban"), async (c) => {
    try {
      const user = await unbanUser(c.req.param("id"));
      auditLog(c, "user.unbanned", { targetId: user.id });
      return apiJson(c, { user });
    } catch (err) {
      return fail(c, err);
    }
  });

export default app;
