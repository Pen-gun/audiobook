import { notFound } from "next/navigation";

// Test-only route: calls notFound() from inside (main) so e2e can check the 404 keeps the frame.
// Never reachable in production builds.
export default function Page() {
  if (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_E2E !== "1") notFound();
  notFound();
}
