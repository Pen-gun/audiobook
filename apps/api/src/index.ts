import "#src/lib/env";
import { serve } from "@hono/node-server";

import app from "#src/app";
import { resumePendingImports } from "#src/features/imports/queue";

const port = Number(process.env.PORT) || 3000;

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🎧 Audiobook backend running on http://localhost:${info.port}`);
});

resumePendingImports().catch((err) => console.error("failed to resume imports", err));

// Graceful shutdown (per Hono Node.js docs) — lets Docker stop the container
// cleanly instead of killing in-flight requests.
process.on("SIGINT", () => {
  server.close();
  process.exit(0);
});
process.on("SIGTERM", () => {
  server.close((err) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    process.exit(0);
  });
});
