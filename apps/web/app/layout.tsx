import type { Metadata } from "next";
import { Geist, Newsreader } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Toaster } from "@/components/ui/sonner";

import { FocusMainOnRouteChange } from "@/components/focus-main-on-route-change";
import { ThemeProvider } from "@/components/theme-provider";
import { QueryProvider } from "@/lib/query-client";
import "./globals.css";

const serif = Newsreader({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-newsreader",
});

const sans = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
});

export const metadata: Metadata = {
  title: { default: "Earmark", template: "%s · Earmark" },
  description: "Audiobooks, free to stream.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${serif.variable} ${sans.variable}`}>
      <body className="bg-background text-foreground pb-[var(--player-h,0px)] font-sans antialiased">
        <a
          href="#main"
          className="bg-primary text-primary-foreground sr-only rounded-md px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          Skip to content
        </a>
        <ThemeProvider>
          <NuqsAdapter>
            <QueryProvider>{children}</QueryProvider>
          </NuqsAdapter>
          <FocusMainOnRouteChange />
          <Toaster
            position="bottom-center"
            offset={{ bottom: "calc(var(--player-h, 0px) + 24px)" }}
            mobileOffset={{ bottom: "calc(var(--player-h, 0px) + 16px)" }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
