import { notFound } from "next/navigation";

// Test-only route: throws so the e2e suite can exercise the error boundary.
export default function Page() {
  if (process.env.NEXT_PUBLIC_E2E !== "1") notFound();
  throw new Error("e2e fixture error");
}
