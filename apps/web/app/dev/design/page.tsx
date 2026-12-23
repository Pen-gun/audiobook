import { ThemeToggle } from "@/components/theme-toggle";

export default function DesignPage() {
  return (
    <main id="main">
      <h1>Design reference</h1>
      <ThemeToggle />
      <div data-testid="radius-sm" className="rounded-sm size-8 border" />
      <div data-testid="radius-md" className="rounded-md size-8 border" />
      <div data-testid="radius-lg" className="rounded-lg size-8 border" />
      <div data-testid="shadow-popover" className="shadow-popover size-8" />
    </main>
  );
}
