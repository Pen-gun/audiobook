import Link from "next/link";

// Stub: S4 replaces this with the real navbar. Keep the name and no-props signature.
export function Navbar() {
  return (
    <header className="border-b border-border px-4 py-4 md:px-8">
      <Link href="/" className="text-h3 font-serif">
        Earmark
      </Link>
    </header>
  );
}
