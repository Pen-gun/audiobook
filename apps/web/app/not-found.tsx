import { NotFoundContent } from "@/components/states/not-found-content";

// Root fallback, used outside (main) where no layout provides `#main`.
export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <NotFoundContent />
    </main>
  );
}
