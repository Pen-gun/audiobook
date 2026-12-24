import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { notFound } from "next/navigation";

import { BookCover } from "@/components/book/book-cover";
import { CoverBackdrop } from "@/components/book/cover-backdrop";
import { coverPalette, coverPalettes } from "@/components/book/cover-palette";
import { MetadataStrip } from "@/components/book/metadata-strip";
import { Rating } from "@/components/book/rating";
import { StatusBadge } from "@/components/book/status-badge";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";

import { Chips, ErrorSample, Overlays, PlayButtons, Rows, TabsDemo } from "./demos";
import { sampleBooks } from "./sample-books";
import { swatches } from "./swatches";

/** One title per cover palette. The palette comes from the title, so this looks for one that lands on each. */
const paletteTitles = coverPalettes.map((palette) => {
  let n = 1;
  while (coverPalette(`Book ${n}`) !== palette) n++;
  return `Book ${n}`;
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `s-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-t border-border pt-8">
      <h2 id={id} className="text-h2">
        {title}
      </h2>
      {children}
    </section>
  );
}

const typeSamples = [
  { name: "Display", className: "text-display font-serif", text: "Stories for the way home" },
  { name: "H1", className: "text-h1 font-serif", text: "The Count of Monte Cristo" },
  { name: "H2", className: "text-h2 font-serif", text: "Continue listening" },
  { name: "H3", className: "text-h3", text: "Chapters" },
  { name: "Body-lg", className: "text-body-lg", text: "A longer lead paragraph for a book page." },
  { name: "Body", className: "text-body", text: "Body copy for descriptions and forms." },
  { name: "Small", className: "text-small", text: "Small text for secondary lines." },
  { name: "Label", className: "text-label", text: "NARRATOR" },
  { name: "Caption", className: "text-caption", text: "Caption under a cover or field." },
];

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main id="main" tabIndex={-1} className="mx-auto flex outline-none max-w-5xl flex-col gap-10 px-4 py-8 md:px-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-h1 font-serif">Earmark · design reference</h1>
        <ThemeToggle />
      </header>

      <Section title="Colour">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {swatches.map((s) => (
            <li key={s.token} className="flex flex-col gap-1">
              <div
                aria-hidden
                className="size-16 rounded-md border border-border"
                style={{ background: `var(--${s.token})` }}
              />
              <span className="text-label break-words">{s.token}</span>
              <span className="text-caption text-muted-foreground">
                {s.light} / {s.dark}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <dl className="flex flex-col gap-3">
          {typeSamples.map((t) => (
            <div key={t.name} className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-6">
              <dt className="text-label w-20 shrink-0 text-muted-foreground">{t.name}</dt>
              <dd className={t.className}>{t.text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Radius and shadow">
        <div className="flex flex-wrap items-center gap-6">
          <div data-testid="radius-sm" className="rounded-sm size-8 border" />
          <div data-testid="radius-md" className="rounded-md size-8 border" />
          <div data-testid="radius-lg" className="rounded-lg size-8 border" />
          <div className="rounded-cover size-8 border" />
          <div data-testid="shadow-popover" className="shadow-popover size-8 rounded-md bg-popover" />
        </div>
        <p className="text-caption text-muted-foreground">sm 6px, md 10px, lg 14px, cover 12px, popover shadow.</p>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Start listening</Button>
          <Button variant="secondary">Add to library</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="link">Link</Button>
          <Button variant="destructive">Delete</Button>
        </div>
        {(["sm", "md", "lg"] as const).map((size) => (
          <div key={size} className="flex flex-wrap items-center gap-3">
            <span className="text-label w-8 text-muted-foreground">{size}</span>
            <Button size={size}>Primary</Button>
            <Button size={size} variant="secondary">
              Secondary
            </Button>
            <Button size={size} variant="ghost">
              Ghost
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled>Disabled</Button>
          <Button loading>Loading</Button>
        </div>
      </Section>

      <Section title="Play button">
        <PlayButtons />
      </Section>

      <Section title="Inputs">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="d-email">Email</Label>
            <Input id="d-email" type="email" placeholder="you@example.com" aria-describedby="d-email-help" />
            <p id="d-email-help" className="text-caption text-muted-foreground">
              We never share it.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="d-name">Name</Label>
            <Input id="d-name" aria-invalid="true" aria-describedby="d-name-err" defaultValue="" />
            <p id="d-name-err" className="text-caption text-destructive">
              Enter your name.
            </p>
          </div>
          <div className="relative flex flex-col gap-2">
            <Label htmlFor="d-search">Search</Label>
            <div className="relative">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <Input id="d-search" type="search" placeholder="Search books" className="pl-9" />
            </div>
          </div>
        </div>
      </Section>

      <Section title="Chips">
        <Chips />
      </Section>

      <Section title="Tabs">
        <TabsDemo />
      </Section>

      <Section title="Status">
        <div className="flex flex-wrap items-center gap-3">
          {(["DRAFT", "PENDING", "PUBLISHED", "ARCHIVED"] as const).map((status) => (
            <StatusBadge key={status} status={status} />
          ))}
        </div>
      </Section>

      <Section title="Rating">
        <div className="flex flex-wrap items-center gap-6">
          <Rating avg={4.7} count={1204} />
          <Rating avg={0} count={0} />
        </div>
      </Section>

      <Section title="Metadata strip">
        <MetadataStrip
          items={[
            { label: "Narrator", value: "William Hootkins" },
            { label: "Length", value: "21 h 2 min" },
            { label: "Language", value: "English" },
            { label: "Released", value: "1851" },
          ]}
        />
      </Section>

      <Section title="Covers">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {sampleBooks.map((book) => (
            <li key={book.id}>
              <BookCover book={book} size="tile" sizes="240px" />
            </li>
          ))}
        </ul>
        <ul className="flex flex-wrap gap-3">
          {sampleBooks.map((book) => (
            <li key={book.id}>
              <BookCover book={book} size="thumb" sizes="48px" className="size-12" />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Cover backdrop">
        <div className="grid gap-4 md:grid-cols-2">
          {sampleBooks.slice(0, 2).map((book) => (
            <div
              key={book.id}
              className="cover-surface relative isolate flex flex-col items-start gap-4 overflow-hidden rounded-lg p-6"
            >
              <CoverBackdrop book={book} />
              <BookCover book={book} size="large" sizes="240px" className="w-60 max-w-full shadow-cover" />
              <p className="text-h2">{book.title}</p>
              <p className="text-small text-muted-foreground">{book.authorName}</p>
              <p className="text-small text-subtle-foreground">Subtle text</p>
              <p className="text-small text-destructive">Couldn&apos;t play</p>
              <div className="flex flex-wrap gap-3">
                <Button>Listen</Button>
                <Button variant="secondary">Browse</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="link">Link</Button>
                <Button variant="destructive">Remove</Button>
              </div>
            </div>
          ))}
        </div>
        <ul role="list" className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {paletteTitles.map((title) => (
            <li
              key={title}
              data-testid="backdrop-palette-sample"
              className="cover-surface relative isolate h-32 overflow-hidden rounded-lg p-4"
            >
              <CoverBackdrop book={{ title, authorName: "", coverUrl: null }} />
              <p className="text-small">{title}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Overlays">
        <Overlays />
      </Section>

      <Section title="Books">
        <Rows />
      </Section>

      <Section title="States">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-border">
            <EmptyState
              title="Nothing here yet"
              body="This is how an empty section looks."
              action={<Button variant="secondary">Browse books</Button>}
            />
          </div>
          <div className="rounded-lg border border-border px-4">
            <ErrorSample />
          </div>
        </div>
      </Section>
    </main>
  );
}
