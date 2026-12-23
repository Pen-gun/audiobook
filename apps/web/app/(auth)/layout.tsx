import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col px-4 py-12">
      <Link href="/" className="text-h2 mb-12 self-center font-serif">
        Earmark
      </Link>
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
    </div>
  );
}
