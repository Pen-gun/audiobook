import "#src/lib/env";
import { serve } from "@hono/node-server";

import app from "#src/app";
import { ipAddressWarning } from "#src/lib/authHelper/ip-address";
import { prisma } from "#src/lib/prisma-helper";
import { resumePendingImports, stopImports } from "#src/features/imports/queue";

const port = Number(process.env.PORT) || 3000;

const ipWarning = ipAddressWarning(process.env);
if (ipWarning) console.warn(ipWarning);

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🎧 Audiobook backend running on http://localhost:${info.port}`);
});

resumePendingImports().catch((err) => console.error("failed to resume imports", err));

// Graceful shutdown (per Hono Node.js docs) — lets Docker stop the container
// cleanly instead of killing in-flight requests. Queued imports stay in the DB
// and resume on the next boot.
let shuttingDown = false;
function shutdown(): void {
  if (shuttingDown) return;
  shuttingDown = true;
  stopImports();
  server.close(async (err) => {
    if (err) console.error(err);
    await prisma.$disconnect().catch((e) => console.error("prisma disconnect failed", e));
    process.exit(err ? 1 : 0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
