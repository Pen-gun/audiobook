"use client";

// Replaces the root layout when it fails, so it needs its own document. It imports the global
// stylesheet for tokens but has no web fonts (system fallbacks apply) and no theme provider.
import "./globals.css";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="bg-background text-foreground font-sans antialiased">
        <main className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center">
          <h1 className="text-h1">Something went wrong</h1>
          <p className="text-body text-muted-foreground">Try again, or come back in a minute.</p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="bg-primary text-primary-foreground text-body h-10 rounded-md px-4 font-medium"
            >
              Try again
            </button>
            {/* A plain anchor: the router may be unavailable when the root layout has failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="border-input text-foreground text-body inline-flex h-10 items-center rounded-md border px-4 font-medium"
            >
              Go to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
