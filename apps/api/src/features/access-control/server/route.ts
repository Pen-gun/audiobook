import { Hono } from "hono";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { prisma } from "#src/lib/prisma-helper";
import { accessMiddleware } from "../middleware";

const me = new Hono()
  .get("/", authMiddleware, async (c) => {
    const { user } = c.get("session");
    const userRoles = await prisma.userRole.findMany({
      where: { userId: user.id },
      select: { role: { select: { key: true, name: true } } },
    });
    const roles = userRoles.map((r) => r.role).sort((a, b) => a.key.localeCompare(b.key));
    return apiJson(
      c,
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          emailVerified: user.emailVerified,
          isSuperAdmin: user.isSuperAdmin,
        },
        roles,
      },
      200,
    );
  })
  .get("/permissions", authMiddleware, accessMiddleware, (c) => {
    const access = c.get("access");
    return apiJson(c, { isSuperAdmin: access.isSuperAdmin, permissions: [...access.permissions].sort() }, 200);
  });

export default me;
