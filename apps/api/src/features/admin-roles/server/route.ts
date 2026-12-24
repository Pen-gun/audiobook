import { roleBody } from "@audiobook/shared";
import { Hono } from "hono";
import { requirePermission } from "#src/features/access-control/middleware";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { auditLog } from "#src/lib/log";
import { RoleServiceError, createRole, deleteRole, listPermissions, listRoles, updateRole } from "../service";

const fail = (c: Parameters<typeof apiJson>[0], err: unknown) => {
  if (err instanceof RoleServiceError) return apiJson(c, { error: err.message, code: err.code }, err.status);
  throw err;
};

// Mounted at /admin: serves /admin/permissions and /admin/roles.
const app = new Hono()
  .get("/permissions", requirePermission("role:manage"), (c) => apiJson(c, { permissions: listPermissions() }))
  .get("/roles", requirePermission("role:manage"), async (c) => apiJson(c, { roles: await listRoles() }))
  .post("/roles", requirePermission("role:manage"), zValidator("json", roleBody), async (c) => {
    try {
      const role = await createRole(c.get("access"), c.req.valid("json"));
      auditLog(c, "role.created", { targetId: role.id, name: role.name, permissionKeys: role.permissionKeys });
      return apiJson(c, { role }, 201);
    } catch (err) {
      return fail(c, err);
    }
  })
  .patch("/roles/:id", requirePermission("role:manage"), zValidator("json", roleBody.partial()), async (c) => {
    try {
      const role = await updateRole(c.get("access"), c.req.param("id"), c.req.valid("json"));
      auditLog(c, "role.updated", { targetId: role.id, name: role.name, permissionKeys: role.permissionKeys });
      return apiJson(c, { role });
    } catch (err) {
      return fail(c, err);
    }
  })
  .delete("/roles/:id", requirePermission("role:manage"), async (c) => {
    try {
      await deleteRole(c.req.param("id"));
      auditLog(c, "role.deleted", { targetId: c.req.param("id") });
      return c.body(null, 204);
    } catch (err) {
      return fail(c, err);
    }
  });

export default app;
