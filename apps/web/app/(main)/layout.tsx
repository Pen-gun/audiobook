import { Footer } from "@/components/footer/footer";
import { Navbar } from "@/components/navbar/navbar";
import { VerifyEmailBanner } from "@/features/auth/components/verify-email-banner";
import { SignUpGate } from "@/features/auth/components/sign-up-gate";
import { PlayerHost } from "@/features/player/components/player-host";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <VerifyEmailBanner />
      <main id="main" tabIndex={-1} className="min-h-[60vh] pb-[var(--player-h,0px)] outline-none">
        {children}
      </main>
      <Footer />
      <PlayerHost />
      <SignUpGate />
    </>
  );
}
