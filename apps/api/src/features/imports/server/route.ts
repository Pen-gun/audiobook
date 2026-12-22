import { paginationQuery, startImportBody } from "@audiobook/shared";
import { Hono } from "hono";
import { z } from "zod";
import { requirePermission } from "#src/features/access-control/middleware";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { ImportConflictError, getImportJob, listImportJobs, searchLibrivox, startImport } from "../service";

const searchQuery = z.object({ q: z.string().trim().min(1).max(200) });

const app = new Hono()
  // `/search` must stay ahead of `/:id`.
  .get("/search", requirePermission("book:import"), zValidator("query", searchQuery), async (c) => {
    try {
      return apiJson(c, { results: await searchLibrivox(c.req.valid("query").q) });
    } catch (err) {
      console.error("librivox search failed", err);
      return apiJson(c, { error: "LibriVox is unavailable", code: "LIBRIVOX_UNAVAILABLE" } as const, 502);
    }
  })
  .get("/", requirePermission("book:import"), zValidator("query", paginationQuery), async (c) => {
    const { cursor, limit } = c.req.valid("query");
    return apiJson(c, await listImportJobs({ cursor, limit }));
  })
  .post("/", requirePermission("book:import"), zValidator("json", startImportBody), async (c) => {
    try {
      const job = await startImport(c.get("session").user.id, c.req.valid("json"));
      return apiJson(c, { job }, 201);
    } catch (err) {
      if (err instanceof ImportConflictError) return apiJson(c, { error: err.message, code: err.code } as const, 409);
      throw err;
    }
  })
  .get("/:id", requirePermission("book:import"), async (c) => {
    const job = await getImportJob(c.req.param("id"));
    if (!job) return apiJson(c, { error: "Import not found", code: "IMPORT_NOT_FOUND" } as const, 404);
    return apiJson(c, { job });
  });

export default app;
