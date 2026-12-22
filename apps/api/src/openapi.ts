import type { Hono } from "hono";

// Hand-written OpenAPI 3.1 spec (same approach as sajilopasal). JSON responses
// use a consistent envelope: successful responses return
// `{ statusCode, data, message, success: true }`; errors return
// `{ statusCode, data: null, message, success: false, errors }`.
export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Audiobook API",
    version: "1.0.0",
    description:
      "Standalone Hono REST API for the Audiobook app (Better Auth + Prisma/PostgreSQL). " +
      "All routes live under `/api`. Successful responses return `{ statusCode, data, message, success: true }`; " +
      "errors return `{ statusCode, data: null, message, success: false, errors }`. " +
      "Progress routes require an authenticated Better Auth session cookie. " +
      "Better Auth exposes additional routes under `/api/auth/*`; only the ones used by the app are documented here " +
      "(these return Better Auth's own response shapes, not the envelope).",
  },
  servers: [{ url: "/", description: "Current deployment" }],
  tags: [
    { name: "Health", description: "Service health." },
    { name: "Auth", description: "Better Auth email/password session endpoints." },
    { name: "Books", description: "Book catalog with chapters." },
    { name: "Chapters", description: "Individual chapter details." },
    { name: "Progress", description: "Per-user listening progress (requires session)." },
  ],
  paths: {
    "/api/health": {
      get: {
        tags: ["Health"],
        summary: "Health check",
        operationId: "healthCheck",
        responses: {
          "200": {
            description: "Service is up.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ApiSuccessResponse" },
                example: {
                  statusCode: 200,
                  data: { status: "ok", service: "audiobook-backend" },
                  message: "Request successful",
                  success: true,
                },
              },
            },
          },
        },
      },
    },
    "/api/auth/sign-up/email": {
      post: {
        tags: ["Auth"],
        summary: "Sign up with email and password",
        operationId: "signUpEmail",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string", example: "Jane Doe" },
                  email: { type: "string", format: "email", example: "jane@example.com" },
                  password: { type: "string", minLength: 8, example: "a-strong-password" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description:
              "User created. Session cookie is set via `Set-Cookie`; body includes the user and a session token.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AuthSessionResponse" },
              },
            },
          },
          "422": { description: "Validation failed (e.g. email already in use, weak password)." },
        },
      },
    },
    "/api/auth/sign-in/email": {
      post: {
        tags: ["Auth"],
        summary: "Sign in with email and password",
        operationId: "signInEmail",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Signed in. Session cookie is set via `Set-Cookie`.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AuthSessionResponse" },
              },
            },
          },
          "401": { description: "Invalid credentials." },
        },
      },
    },
    "/api/auth/get-session": {
      get: {
        tags: ["Auth"],
        summary: "Get the current session",
        operationId: "getSession",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": {
            description: "Current session and user, or `null` when not signed in.",
          },
        },
      },
    },
    "/api/auth/sign-out": {
      post: {
        tags: ["Auth"],
        summary: "Sign out",
        operationId: "signOut",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": { description: "Session revoked and cookie cleared." },
        },
      },
    },
    "/api/books": {
      get: {
        tags: ["Books"],
        summary: "List all books",
        description: "Returns all books (newest first) with their chapters ordered by `order`.",
        operationId: "listBooks",
        responses: {
          "200": {
            description: "Book list in `data.books`.",
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/ApiSuccessResponse" },
                    {
                      type: "object",
                      properties: {
                        data: {
                          type: "object",
                          properties: {
                            books: {
                              type: "array",
                              items: { $ref: "#/components/schemas/BookWithChapters" },
                            },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        },
      },
    },
    "/api/books/{id}": {
      get: {
        tags: ["Books"],
        summary: "Get a single book",
        operationId: "getBook",
        parameters: [{ $ref: "#/components/parameters/BookId" }],
        responses: {
          "200": {
            description: "The book (with ordered chapters) in `data.book`.",
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/ApiSuccessResponse" },
                    {
                      type: "object",
                      properties: {
                        data: {
                          type: "object",
                          properties: {
                            book: { $ref: "#/components/schemas/BookWithChapters" },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/chapters/{id}": {
      get: {
        tags: ["Chapters"],
        summary: "Get a single chapter",
        operationId: "getChapter",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "Chapter ID.",
          },
        ],
        responses: {
          "200": {
            description: "Chapter details in `data.chapter`.",
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/ApiSuccessResponse" },
                    {
                      type: "object",
                      properties: {
                        data: {
                          type: "object",
                          properties: {
                            chapter: { $ref: "#/components/schemas/Chapter" },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/api/progress/{bookId}": {
      get: {
        tags: ["Progress"],
        summary: "Get the current user's progress for a book",
        operationId: "getProgress",
        security: [{ sessionCookie: [] }],
        parameters: [{ $ref: "#/components/parameters/ProgressBookId" }],
        responses: {
          "200": {
            description: "The user's progress in `data.progress`.",
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/ApiSuccessResponse" },
                    {
                      type: "object",
                      properties: {
                        data: {
                          type: "object",
                          properties: {
                            progress: { $ref: "#/components/schemas/Progress" },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          "401": { $ref: "#/components/responses/Unauthorized" },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
      put: {
        tags: ["Progress"],
        summary: "Upsert the current user's progress for a book",
        description: "Creates or updates the listening position. One progress row per user per book.",
        operationId: "upsertProgress",
        security: [{ sessionCookie: [] }],
        parameters: [{ $ref: "#/components/parameters/ProgressBookId" }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["chapterId"],
                properties: {
                  chapterId: {
                    type: "string",
                    description: "Chapter the user is currently on.",
                    example: "1b5704fa-1cc6-4b9b-b28d-928665e83151",
                  },
                  positionSec: {
                    type: "integer",
                    minimum: 0,
                    default: 0,
                    description: "Playback position in seconds within the chapter.",
                    example: 42,
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "The created or updated progress in `data.progress`.",
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/ApiSuccessResponse" },
                    {
                      type: "object",
                      properties: {
                        data: {
                          type: "object",
                          properties: {
                            progress: { $ref: "#/components/schemas/Progress" },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          "400": { description: "Request body failed validation (Zod issues in `errors`)." },
          "401": { $ref: "#/components/responses/Unauthorized" },
          "404": { $ref: "#/components/responses/NotFound" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "better-auth.session_token",
        description: "Better Auth session cookie, set by the sign-up/sign-in endpoints.",
      },
    },
    parameters: {
      BookId: {
        name: "id",
        in: "path",
        required: true,
        schema: { type: "string", format: "uuid" },
        description: "Book ID.",
      },
      ProgressBookId: {
        name: "bookId",
        in: "path",
        required: true,
        schema: { type: "string", format: "uuid" },
        description: "Book ID.",
      },
    },
    responses: {
      NotFound: {
        description: "Resource not found.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ApiFailureResponse" },
            example: {
              statusCode: 404,
              data: null,
              message: "Book not found",
              success: false,
              errors: [],
            },
          },
        },
      },
      Unauthorized: {
        description: "No valid session.",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ApiFailureResponse" },
            example: {
              statusCode: 401,
              data: null,
              message: "Unauthorized",
              success: false,
              errors: [],
            },
          },
        },
      },
    },
    schemas: {
      ApiSuccessResponse: {
        type: "object",
        properties: {
          statusCode: { type: "integer", example: 200 },
          data: { type: "object", nullable: true },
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
        },
      },
      Book: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          title: { type: "string", example: "The Silent Signal" },
          author: { type: "string", example: "Maya Ellison" },
          description: { type: "string", nullable: true },
          coverImageUrl: { type: "string", format: "uri", nullable: true },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      Chapter: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          bookId: { type: "string", format: "uuid" },
          title: { type: "string", example: "First Contact" },
          order: { type: "integer", example: 1 },
          audioUrl: { type: "string", format: "uri" },
          durationSec: { type: "integer", example: 1320 },
        },
      },
      BookWithChapters: {
        allOf: [
          { $ref: "#/components/schemas/Book" },
          {
            type: "object",
            properties: {
              chapters: { type: "array", items: { $ref: "#/components/schemas/Chapter" } },
            },
          },
        ],
      },
      Progress: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          userId: { type: "string" },
          bookId: { type: "string", format: "uuid" },
          chapterId: { type: "string", format: "uuid" },
          positionSec: { type: "integer", example: 42 },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      AuthSessionResponse: {
        type: "object",
        properties: {
          token: { type: "string", description: "Session token (also set as a cookie)." },
          user: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              email: { type: "string", format: "email" },
              emailVerified: { type: "boolean" },
              image: { type: "string", nullable: true },
              createdAt: { type: "string", format: "date-time" },
              updatedAt: { type: "string", format: "date-time" },
            },
          },
        },
      },
    },
  },
} as const;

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
export const registerOpenApiDocs = (app: Hono) => {
  app.get("/openapi.json", (c) => c.json(openApiSpec));
  app.get("/docs", (c) => c.html(swaggerHtml()));
};
