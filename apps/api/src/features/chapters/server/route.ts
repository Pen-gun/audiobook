import { Hono } from "hono";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { prisma } from "#src/lib/prisma-helper";

const app = new Hono()
  // GET /api/chapters/:id — single chapter details.
  .get("/:id", async (c) => {
    const { id } = c.req.param();
    const chapter = await prisma.chapter.findUnique({
      where: { id },
    });

    if (!chapter) {
      return apiJson(c, { error: "Chapter not found" }, 404);
    }

    return apiJson(c, { chapter });
  });

export default app;
