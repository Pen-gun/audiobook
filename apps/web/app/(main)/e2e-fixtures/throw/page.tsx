import { cookies } from "next/headers";
import { notFound } from "next/navigation";

// Test-only route: throws while the `e2e-throw=1` cookie is set, so the e2e suite can exercise the
// error boundary and recovery. Never reachable in production builds.
export default async function Page() {
  if (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_E2E !== "1") notFound();
  const jar = await cookies();
  if (jar.get("e2e-throw")?.value === "1") throw new Error("e2e fixture error");
  return (
    <div className="px-4 py-8 md:px-8">
      <h1 className="text-h1">Recovered</h1>
    </div>
  );
}
