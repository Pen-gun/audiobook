import { NotFoundContent } from "@/components/states/not-found-content";

// The (main) layout already renders `<main id="main">`, so this renders the body only.
export default function MainNotFound() {
  return <NotFoundContent />;
}
