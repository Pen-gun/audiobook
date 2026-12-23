import { notFound } from "next/navigation";
import { PlayTrigger } from "./play-trigger";

// Test-only route: a Play button that starts the demo book so e2e can drive the player.
// Never reachable in production builds. P3 replaces it with real flows.
export default function Page() {
  if (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_E2E !== "1") notFound();
  return (
    <div className="px-4 py-8 md:px-8">
      <h1 className="text-h1">Player fixture</h1>
      <PlayTrigger />
    </div>
  );
}
