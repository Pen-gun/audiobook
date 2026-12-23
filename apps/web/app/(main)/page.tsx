import Link from "next/link";

// Placeholder until P1 replaces the home page.
export default function Page() {
  return (
    <div className="px-4 py-8 md:px-8">
      <h1 className="text-h1">Earmark</h1>
      <Link href="/dev/design" className="text-small text-primary underline-offset-4 hover:underline">
        Design system
      </Link>
    </div>
  );
}
