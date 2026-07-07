import { Hono } from "hono";

import { prisma } from "../../../lib/prisma";

const app = new Hono()
  // GET /chapters/:id — single chapter details.
  .get("/:id", async (c) => {
    const { id } = c.req.param();
    const chapter = await prisma.chapter.findUnique({
      where: { id },
    });

    if (!chapter) {
      return c.json({ error: "Chapter not found" }, 404);
    }

    return c.json({ data: chapter });
  });

export default app;
