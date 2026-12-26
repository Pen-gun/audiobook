import {
  createBookBody,
  createBookmarkBody,
  createChapterBody,
  libraryQuery,
  paginationQuery,
  presignUploadBody,
  reorderChaptersBody,
  roleBody,
  setBookStatusBody,
  setUserRolesBody,
  startImportBody,
  updateBookBody,
  updateBookmarkBody,
  upsertProgressBody,
  upsertReviewBody,
  bookListQuery,
} from "@audiobook/shared";
import type { Hono } from "hono";
import { z } from "zod";

// OpenAPI 3.1 spec assembled from a route table. Request bodies / queries come
// from the same zod schemas the routes validate with (`z.toJSONSchema`), so the
// document cannot drift from the validators. Responses use the API envelope:
// success `{ statusCode, data, message, success: true }`, errors
// `{ statusCode, data: null, message, success: false, errors, code? }`.

type Auth = "none" | "optional" | "session";

interface RouteDoc {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string; // OpenAPI style, without the /api prefix
  tag: string;
  summary: string;
  auth?: Auth;
  /** Permission key(s) required (any of). Super admin always passes. */
  permission?: string;
  superAdmin?: boolean;
  description?: string;
  body?: z.ZodType;
  query?: z.ZodType;
  noContent?: boolean;
}

const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;

const listQuery = paginationQuery.extend({ q: z.string().optional(), status: z.string().optional() });
const usersQuery = paginationQuery.extend({ q: z.string().optional() });
const searchQuery = z.object({ q: z.string().min(1).max(200) });
const bookmarksQuery = z.object({ bookId: z.string().min(1) });
const progressQuery = paginationQuery.extend({ status: z.enum(["in_progress", "finished"]).optional() });
const reviewsQuery = paginationQuery.extend({ bookId: z.string().min(1) });
const genreBody = z.object({ name: z.string().min(1).max(60) });
const chapterTitleBody = z.object({ title: z.string().min(1).max(200) });

const routes: RouteDoc[] = [
  { method: "get", path: "/health", tag: "Health", summary: "Liveness check" },
  {
    method: "get",
    path: "/ready",
    tag: "Health",
    summary: "Readiness probe",
    description: "200 when the database answers `SELECT 1`, otherwise 503 with code `UNAVAILABLE`.",
  },

  // Auth (Better Auth)
  { method: "post", path: "/auth/sign-up/email", tag: "Auth", summary: "Sign up with email and password" },
  { method: "post", path: "/auth/sign-in/email", tag: "Auth", summary: "Sign in with email and password" },
  { method: "get", path: "/auth/get-session", tag: "Auth", summary: "Get the current session", auth: "session" },
  { method: "post", path: "/auth/sign-out", tag: "Auth", summary: "Sign out", auth: "session" },

  // Me
  { method: "get", path: "/me", tag: "Me", summary: "Current user and roles", auth: "session" },
  {
    method: "get",
    path: "/me/permissions",
    tag: "Me",
    summary: "Current user's effective permissions",
    auth: "session",
  },

  // Catalogue
  { method: "get", path: "/home", tag: "Catalogue", summary: "Home shelves", auth: "optional" },
  {
    method: "get",
    path: "/books",
    tag: "Catalogue",
    summary: "List / search published books",
    query: bookListQuery,
  },
  { method: "get", path: "/books/{slug}", tag: "Catalogue", summary: "Get a published book by slug" },
  { method: "get", path: "/genres", tag: "Genres", summary: "List genres with published-book counts" },
  {
    method: "post",
    path: "/genres",
    tag: "Genres",
    summary: "Create a genre",
    auth: "session",
    permission: "genre:manage",
    body: genreBody,
  },
  {
    method: "patch",
    path: "/genres/{id}",
    tag: "Genres",
    summary: "Rename a genre",
    auth: "session",
    permission: "genre:manage",
    body: genreBody,
  },
  {
    method: "delete",
    path: "/genres/{id}",
    tag: "Genres",
    summary: "Delete a genre",
    auth: "session",
    permission: "genre:manage",
  },

  // Listening
  {
    method: "get",
    path: "/chapters/{id}/stream",
    tag: "Listening",
    summary: "Presigned audio URL for a chapter",
    description:
      "Requires a verified email. Returns `{ url, expiresAt }` (presigned GET, 3600 s). 404 `BOOK_UNAVAILABLE` for unpublished books.",
    auth: "session",
  },
  { method: "get", path: "/progress", tag: "Listening", summary: "List listening progress", auth: "session", query: progressQuery },
  { method: "get", path: "/progress/{bookId}", tag: "Listening", summary: "Progress for a book", auth: "session" },
  {
    method: "put",
    path: "/progress/{bookId}",
    tag: "Listening",
    summary: "Upsert progress for a book",
    description: "Position is clamped to the chapter duration; a chapter from another book returns 400.",
    auth: "session",
    body: upsertProgressBody,
  },
  { method: "get", path: "/bookmarks", tag: "Listening", summary: "List bookmarks for a book", auth: "session", query: bookmarksQuery },
  { method: "post", path: "/bookmarks", tag: "Listening", summary: "Create a bookmark", auth: "session", body: createBookmarkBody },
  { method: "patch", path: "/bookmarks/{id}", tag: "Listening", summary: "Update a bookmark", auth: "session", body: updateBookmarkBody },
  { method: "delete", path: "/bookmarks/{id}", tag: "Listening", summary: "Delete a bookmark", auth: "session", noContent: true },

  // Library
  { method: "get", path: "/library", tag: "Library", summary: "List saved / in-progress / finished books", auth: "session", query: libraryQuery },
  { method: "get", path: "/library/{bookId}", tag: "Library", summary: "Is the book saved?", auth: "session" },
  { method: "put", path: "/library/{bookId}", tag: "Library", summary: "Save a book", auth: "session" },
  { method: "delete", path: "/library/{bookId}", tag: "Library", summary: "Remove a book from the library", auth: "session", noContent: true },

  // Reviews
  { method: "get", path: "/reviews", tag: "Reviews", summary: "List reviews for a book", query: reviewsQuery },
  { method: "get", path: "/reviews/mine/{bookId}", tag: "Reviews", summary: "The caller's review of a book", auth: "session" },
  { method: "put", path: "/reviews/{bookId}", tag: "Reviews", summary: "Create or update the caller's review", auth: "session", body: upsertReviewBody },
  { method: "delete", path: "/reviews/{bookId}", tag: "Reviews", summary: "Delete the caller's review", auth: "session", noContent: true },
  {
    method: "delete",
    path: "/reviews/id/{reviewId}",
    tag: "Reviews",
    summary: "Delete any review (moderation)",
    auth: "session",
    permission: "review:delete:any",
    noContent: true,
  },

  // Admin: books
  {
    method: "get",
    path: "/admin/books",
    tag: "Admin Books",
    summary: "List books (own or all, by permission)",
    description: "Holders of `book:update:any` or `book:publish` see every book; holders of only `book:create` or `book:update:own` see their own.",
    auth: "session",
    permission: "book:create, book:update:any, book:update:own or book:publish",
    query: listQuery,
  },
  { method: "post", path: "/admin/books", tag: "Admin Books", summary: "Create a book", auth: "session", permission: "book:create", body: createBookBody },
  {
    method: "get",
    path: "/admin/books/{id}",
    tag: "Admin Books",
    summary: "Get a book with chapters",
    auth: "session",
    permission: "book:create or book:update:own (own books), book:update:any or book:publish (read-only)",
  },
  {
    method: "patch",
    path: "/admin/books/{id}",
    tag: "Admin Books",
    summary: "Update a book",
    auth: "session",
    permission: "book:create (own drafts), book:update:own (own books) or book:update:any",
    body: updateBookBody,
  },
  {
    method: "post",
    path: "/admin/books/{id}/status",
    tag: "Admin Books",
    summary: "Change book status (publish, unpublish, archive)",
    description: "Publishing needs `book:publish`; archiving needs the book:delete permission; the last chapter of a published book cannot be removed.",
    auth: "session",
    permission: "book:publish (publish), book:delete:own / book:delete:any (archive), otherwise book:create (own drafts) / book:update:own / book:update:any",
    body: setBookStatusBody,
  },
  {
    method: "delete",
    path: "/admin/books/{id}",
    tag: "Admin Books",
    summary: "Permanently delete an archived book and its S3 objects",
    auth: "session",
    superAdmin: true,
  },
  {
    method: "post",
    path: "/admin/books/{id}/chapters",
    tag: "Admin Books",
    summary: "Add a chapter",
    auth: "session",
    permission: "book:create (own drafts), book:update:own (own books) or book:update:any",
    body: createChapterBody,
  },
  {
    method: "put",
    path: "/admin/books/{id}/chapters/order",
    tag: "Admin Books",
    summary: "Reorder chapters",
    auth: "session",
    permission: "book:create (own drafts), book:update:own (own books) or book:update:any",
    body: reorderChaptersBody,
  },
  {
    method: "patch",
    path: "/admin/books/{id}/chapters/{chapterId}",
    tag: "Admin Books",
    summary: "Rename a chapter",
    auth: "session",
    permission: "book:create (own drafts), book:update:own (own books) or book:update:any",
    body: chapterTitleBody,
  },
  {
    method: "delete",
    path: "/admin/books/{id}/chapters/{chapterId}",
    tag: "Admin Books",
    summary: "Delete a chapter",
    auth: "session",
    permission: "book:create (own drafts), book:update:own (own books) or book:update:any",
  },

  // Admin: uploads
  {
    method: "post",
    path: "/admin/uploads/presign",
    tag: "Admin Uploads",
    summary: "Presigned PUT URL for a cover or audio upload",
    auth: "session",
    permission: "book:create (own drafts), book:update:own (own books) or book:update:any",
    body: presignUploadBody,
  },

  // Admin: users
  {
    method: "get",
    path: "/admin/chapters/{id}/stream",
    tag: "Admin Books",
    summary: "Preview a chapter's audio in any book status",
    description:
      "Returns `{ url, expiresAt }` like the public stream (presigned GET, 3600 s, or the external URL with `expiresAt: null`), for DRAFT, PENDING, PUBLISHED or ARCHIVED books. 404 `CHAPTER_NOT_FOUND` for an unknown chapter.",
    auth: "session",
    permission: "book:publish, or book:create / book:update:own (own books) / book:update:any",
  },
  { method: "get", path: "/admin/users", tag: "Admin Users", summary: "List users", auth: "session", permission: "user:read", query: usersQuery },
  { method: "get", path: "/admin/users/{id}", tag: "Admin Users", summary: "Get a user", auth: "session", permission: "user:read" },
  { method: "put", path: "/admin/users/{id}/roles", tag: "Admin Users", summary: "Replace a user's roles", description: "Roles being added may only bring permissions the caller has too (403 `CANNOT_GRANT`).", auth: "session", permission: "role:manage", body: setUserRolesBody },
  { method: "post", path: "/admin/users/{id}/ban", tag: "Admin Users", summary: "Ban a user", description: "Banning yourself or a super admin returns 403.", auth: "session", permission: "user:ban" },
  { method: "post", path: "/admin/users/{id}/unban", tag: "Admin Users", summary: "Unban a user", auth: "session", permission: "user:ban" },

  // Admin: roles
  { method: "get", path: "/admin/permissions", tag: "Admin Roles", summary: "List all permission keys", auth: "session", permission: "role:manage" },
  { method: "get", path: "/admin/roles", tag: "Admin Roles", summary: "List roles", auth: "session", permission: "role:manage" },
  { method: "post", path: "/admin/roles", tag: "Admin Roles", summary: "Create a role", description: "Takes only permissions the caller has (403 `CANNOT_GRANT`).", auth: "session", permission: "role:manage", body: roleBody },
  { method: "patch", path: "/admin/roles/{id}", tag: "Admin Roles", summary: "Edit a role", description: "The system `Listener` role cannot be renamed or get `role:manage`; its other permissions can be edited. Only permissions the caller has can be added (403 `CANNOT_GRANT`).", auth: "session", permission: "role:manage", body: roleBody.partial() },
  { method: "delete", path: "/admin/roles/{id}", tag: "Admin Roles", summary: "Delete a role", description: "The system `Listener` role cannot be deleted.", auth: "session", permission: "role:manage" },

  // Admin: imports
  { method: "get", path: "/admin/imports/search", tag: "Admin Imports", summary: "Search LibriVox", auth: "session", permission: "book:import", query: searchQuery },
  { method: "get", path: "/admin/imports", tag: "Admin Imports", summary: "List import jobs", auth: "session", permission: "book:import", query: paginationQuery },
  {
    method: "post",
    path: "/admin/imports",
    tag: "Admin Imports",
    summary: "Start a background import",
    description: "Returns 201 with the job; 409 if the source is already being imported or exists.",
    auth: "session",
    permission: "book:import",
    body: startImportBody,
  },
  { method: "get", path: "/admin/imports/{id}", tag: "Admin Imports", summary: "Get an import job", auth: "session", permission: "book:import" },
];

const tagDescriptions: Record<string, string> = {
  Health: "Liveness and readiness.",
  Auth: "Better Auth email/password session endpoints (Better Auth's own response shapes).",
  Me: "The signed-in user and their permissions.",
  Catalogue: "Public catalogue (published books only).",
  Genres: "Genres.",
  Listening: "Streaming, progress and bookmarks (any signed-in, non-banned user).",
  Library: "The user's saved books.",
  Reviews: "Book reviews.",
  "Admin Books": "Book and chapter management.",
  "Admin Uploads": "Presigned uploads to S3.",
  "Admin Users": "User management.",
  "Admin Roles": "Roles and permissions.",
  "Admin Imports": "LibriVox import jobs.",
};

const errorRef = { $ref: "#/components/schemas/ApiFailureResponse" };

function buildOperation(r: RouteDoc) {
  const auth = r.auth ?? "none";
  const notes: string[] = [];
  if (r.description) notes.push(r.description);
  if (r.permission) notes.push(`Requires permission: \`${r.permission}\` (super admin always passes).`);
  if (r.superAdmin) notes.push("Requires: super admin.");
  if (auth === "session" && !r.permission && !r.superAdmin) notes.push("Requires a signed-in, non-banned user.");
  if (auth === "optional") notes.push("Works anonymously; personalised when signed in.");

  const parameters: unknown[] = [...r.path.matchAll(/\{(\w+)\}/g)].map((m) => ({
    name: m[1],
    in: "path",
    required: true,
    schema: { type: "string" },
  }));
  if (r.query) {
    const schema = json(r.query) as { properties?: Record<string, unknown>; required?: string[] };
    for (const [name, prop] of Object.entries(schema.properties ?? {})) {
      parameters.push({ name, in: "query", required: schema.required?.includes(name) ?? false, schema: prop });
    }
  }

  const responses: Record<string, unknown> = {
    [r.noContent ? "204" : "200"]: r.noContent
      ? { description: "No content." }
      : {
          description: "Success envelope; the payload is in `data`.",
          content: { "application/json": { schema: { $ref: "#/components/schemas/ApiSuccessResponse" } } },
        },
  };
  if (r.body || r.query) responses["400"] = { description: "Validation failed.", content: { "application/json": { schema: errorRef } } };
  if (auth === "session") {
    responses["401"] = { description: "No valid session.", content: { "application/json": { schema: errorRef } } };
    if (r.permission || r.superAdmin) {
      responses["403"] = { description: "Missing permission.", content: { "application/json": { schema: errorRef } } };
    }
  }

  return {
    tags: [r.tag],
    summary: r.summary,
    ...(notes.length ? { description: notes.join(" ") } : {}),
    operationId: `${r.method}${r.path.replace(/[{}]/g, "").split(/[/-]/).filter(Boolean).map((x) => x[0]!.toUpperCase() + x.slice(1)).join("")}`,
    ...(auth === "session" ? { security: [{ sessionCookie: [] }] } : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(r.body
      ? { requestBody: { required: true, content: { "application/json": { schema: json(r.body) } } } }
      : {}),
    responses,
  };
}

const paths: Record<string, Record<string, unknown>> = {};
for (const r of routes) {
  const key = `/api${r.path}`;
  (paths[key] ??= {})[r.method] = buildOperation(r);
}

export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Audiobook API",
    version: "1.0.0",
    description:
      "Hono REST API for the Audiobook platform. All routes live under `/api`. " +
      "Successful responses return `{ statusCode, data, message, success: true }`; errors return " +
      "`{ statusCode, data: null, message, success: false, errors, code? }`. " +
      "Authenticated routes use the Better Auth session cookie. Authorisation is permission-based; " +
      "the required permission is noted on each operation.",
  },
  servers: [{ url: "/", description: "Current deployment" }],
  tags: Object.entries(tagDescriptions).map(([name, description]) => ({ name, description })),
  paths,
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "better-auth.session_token",
        description: "Better Auth session cookie, set by the sign-up/sign-in endpoints.",
      },
    },
    schemas: {
      ApiSuccessResponse: {
        type: "object",
        properties: {
          statusCode: { type: "integer", example: 200 },
          data: { type: ["object", "null"] },
          message: { type: "string", example: "Request successful" },
          success: { type: "boolean", const: true },
        },
      },
      ApiFailureResponse: {
        type: "object",
        properties: {
          statusCode: { type: "integer", example: 404 },
          data: { type: "null" },
          message: { type: "string" },
          success: { type: "boolean", const: false },
          errors: { type: "array", items: {} },
          code: { type: "string", description: "Machine-readable error code, when given." },
        },
      },
    },
  },
};

function swaggerHtml() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Audiobook API Docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
    <style>
      body { margin: 0; background: #f8fafc; }
      .swagger-ui .topbar { display: none; }
    </style>
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js" crossorigin></script>
    <script>
      window.ui = SwaggerUIBundle({
        url: "/api/openapi.json",
        dom_id: "#swagger-ui",
        deepLinking: true,
        persistAuthorization: true,
        displayRequestDuration: true,
        defaultModelsExpandDepth: -1
      });
    </script>
  </body>
</html>`;
}

// Registered on the /api-basePath app → /api/openapi.json and /api/docs.
// Not in production: the docs list every endpoint and are only for development.
export const registerOpenApiDocs = (app: Hono, nodeEnv = process.env.NODE_ENV) => {
  if (nodeEnv === "production") return;
  app.get("/openapi.json", (c) => c.json(openApiSpec));
  app.get("/docs", (c) => c.html(swaggerHtml()));
};
