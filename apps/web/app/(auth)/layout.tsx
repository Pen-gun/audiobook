import Link from "next/link";
import { LogoStacked } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col px-4 py-12">
      <header className="mb-12 self-center">
        <Link href="/">
          <LogoStacked className="h-36" />
        </Link>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
    </div>
  );
}
