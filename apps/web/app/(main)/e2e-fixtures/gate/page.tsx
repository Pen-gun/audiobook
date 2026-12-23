import { notFound } from "next/navigation";
import { GateTrigger } from "./gate-trigger";

// Test-only route: a button that opens the sign-up gate so e2e can run axe against it.
// Never reachable in production builds.
export default function Page() {
  if (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_E2E !== "1") notFound();
  return (
    <div className="px-4 py-8 md:px-8">
      <h1 className="text-h1">Gate fixture</h1>
      <GateTrigger />
    </div>
  );
}
