// WARNING: re-adding a component overwrites local patches. components/ui/slider.tsx carries a
// local `thumbProps` patch (thumb aria-label / aria-valuetext); re-apply it after adding slider.
// Wrapper around `shadcn add`. The shadcn registry currently ships components that
// `import { cn } from "cn"` and declares the unrelated npm package "cn" as a dependency.
// This runs the CLI, then rewrites those imports to our own `@/lib/utils` and removes
// the stray package. Usage: pnpm shadcn:add dropdown-menu dialog ...
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

// Pinned so component output does not change under us; bump deliberately.
const SHADCN_VERSION = "4.24.1";
run("pnpm", ["dlx", `shadcn@${SHADCN_VERSION}`, "add", ...process.argv.slice(2), "--yes"]);

const dir = join(process.cwd(), "components", "ui");
for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsx"))) {
  const path = join(dir, file);
  const src = readFileSync(path, "utf8");
  const fixed = src.replaceAll('from "cn"', 'from "@/lib/utils"');
  if (fixed !== src) writeFileSync(path, fixed);
}

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
if (pkg.dependencies?.cn) run("pnpm", ["remove", "cn"]);
