import { notFound } from "next/navigation";

// Catch-all so unknown URLs render inside the (main) frame (navbar, footer, player)
// through app/(main)/not-found.tsx instead of the bare root fallback.
export default function Page() {
  notFound();
}
