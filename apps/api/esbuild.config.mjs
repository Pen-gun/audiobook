import { build } from "esbuild";

// Everything goes into the output files, so the Docker image needs no node_modules.
await build({
  entryPoints: { index: "src/index.ts", seed: "prisma/seed.ts" },
  outdir: "dist",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  // Optional native driver; pg works without it.
  external: ["pg-native"],
  // Bundled CommonJS packages still call require() for Node's own modules.
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});
