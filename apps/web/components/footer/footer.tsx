"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";

const linkClass = "text-small text-foreground hover:underline underline-offset-4";

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-label text-subtle-foreground">{title}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </div>
  );
}

export function Footer() {
  const me = useMe();
  const { signOut, pending } = useSignOut();
  // While `me` is pending the signed-out links show; errors also count as signed out.
  const signedIn = !!me.data;

  return (
    <footer className="border-t border-border px-4 pt-16 pb-12 md:pt-24">
      <div className="mx-auto flex max-w-screen-xl flex-col gap-8">
        <div className="flex flex-col gap-8 md:flex-row md:gap-24">
          <div className="flex flex-col gap-2 md:w-72">
            <Link href="/" className="text-wordmark text-foreground">
              Earmark
            </Link>
            <p className="text-small text-muted-foreground">Audiobooks, free to stream.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-col gap-8 md:flex-row md:gap-24">
            <Column title="Listen">
              <li>
                <Link href="/" className={linkClass}>
                  Home
                </Link>
              </li>
              <li>
                <Link href="/browse" className={linkClass}>
                  Browse
                </Link>
              </li>
              {signedIn ? (
                <li>
                  <Link href="/library" className={linkClass}>
                    Library
                  </Link>
                </li>
              ) : null}
            </Column>
            <Column title="Account">
              {signedIn ? (
                <>
                  <li>
                    <Link href="/library" className={linkClass}>
                      Your library
                    </Link>
                  </li>
                  <li>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => void signOut()}
                      className="h-auto justify-start p-0 text-small font-normal underline-offset-4 hover:bg-transparent hover:underline"
                    >
                      Sign out
                    </Button>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link href="/sign-in" className={linkClass}>
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link href="/sign-up" className={linkClass}>
                      Sign up
                    </Link>
                  </li>
                </>
              )}
            </Column>
          </nav>
        </div>
        <p className="text-caption text-muted-foreground">
          Many recordings are public-domain readings from{" "}
          <a
            href="https://librivox.org"
            rel="noopener"
            className="underline underline-offset-4 hover:text-foreground"
          >
            LibriVox
          </a>{" "}
          volunteers.
        </p>
        {/* suppressHydrationWarning: the server and browser may disagree across New Year's. */}
        <p className="text-caption text-muted-foreground" suppressHydrationWarning>
          © {new Date().getFullYear()} Earmark
        </p>
      </div>
    </footer>
  );
}
