import { Hono } from "hono";
import { z } from "zod";

import { Prisma } from "#generated/prisma/client";
import { requirePermission } from "#src/features/access-control/middleware";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { prisma } from "#src/lib/prisma-helper";
import { slugify } from "#src/lib/slug";

const genreBody = z.object({ name: z.string().trim().min(1).max(60) });

const exists = (c: Parameters<typeof apiJson>[0]) =>
  apiJson(c, { error: "Genre already exists", code: "GENRE_EXISTS" }, 409);

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

const app = new Hono()
  // GET /api/genres — genres with published-book counts (?all=1 includes empty ones).
  .get("/", async (c) => {
    const all = ["1", "true"].includes(c.req.query("all") ?? "");
    const rows = await prisma.genre.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { books: { where: { book: { status: "PUBLISHED" } } } } } },
    });
    const genres = rows
      .map((g) => ({ id: g.id, name: g.name, slug: g.slug, bookCount: g._count.books }))
      .filter((g) => all || g.bookCount > 0);
    return apiJson(c, { genres });
  })
  .post("/", requirePermission("genre:manage"), zValidator("json", genreBody), async (c) => {
    const { name } = c.req.valid("json");
    const slug = slugify(name);
    if (!slug) return apiJson(c, { error: "Invalid genre name" }, 400);
    try {
      const genre = await prisma.genre.create({ data: { name, slug } });
      return apiJson(c, { genre: { ...genre, bookCount: 0 } }, 201);
    } catch (e) {
      if (isUniqueViolation(e)) return exists(c);
      throw e;
    }
  })
  .patch("/:id", requirePermission("genre:manage"), zValidator("json", genreBody), async (c) => {
    const { name } = c.req.valid("json");
    const slug = slugify(name);
    if (!slug) return apiJson(c, { error: "Invalid genre name" }, 400);
    try {
      const genre = await prisma.genre.update({ where: { id: c.req.param("id") }, data: { name, slug } });
      return apiJson(c, { genre });
    } catch (e) {
      if (isUniqueViolation(e)) return exists(c);
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
        return apiJson(c, { error: "Genre not found", code: "GENRE_NOT_FOUND" }, 404);
      throw e;
    }
  })
  .delete("/:id", requirePermission("genre:manage"), async (c) => {
    try {
      await prisma.genre.delete({ where: { id: c.req.param("id") } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
        return apiJson(c, { error: "Genre not found", code: "GENRE_NOT_FOUND" }, 404);
      throw e;
    }
    return c.body(null, 204);
  });

export default app;
