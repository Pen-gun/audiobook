"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDebounceCallback } from "usehooks-ts";
import { Input } from "@/components/ui/input";
import { clean } from "@/features/search/browse-query";

const TYPING_DELAY_MS = 300;

/**
 * The user search box. Typed text is local and reaches the URL after a pause, or at once on Enter. A `q` that
 * changed for another reason (Back, Clear search) replaces the text; this box's own write coming back does not.
 */
export function UserSearch({ q, setQ }: { q: string | null; setQ: (value: string | null) => unknown }) {
  const [text, setText] = useState(q ?? "");
  const written = useRef(q);
  const setQRef = useRef(setQ);
  useEffect(() => {
    setQRef.current = setQ;
  }, [setQ]);

  const write = useCallback((value: string) => {
    written.current = clean(value);
    void setQRef.current(written.current);
  }, []);
  const writeSoon = useDebounceCallback(write, TYPING_DELAY_MS);

  useEffect(() => {
    if (q === written.current) return;
    written.current = q;
    writeSoon.cancel();
    setText(q ?? "");
  }, [q, writeSoon]);

  return (
    <form
      role="search"
      className="relative max-w-md"
      onSubmit={(event) => {
        event.preventDefault();
        writeSoon.cancel();
        write(text);
      }}
    >
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label="Search users"
        placeholder="Search name or email"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          writeSoon(event.target.value);
        }}
        // Leaving the field ends the typing. A write still waiting would land after a link pressed next, and
        // changing the URL then cancels that navigation.
        onBlur={writeSoon.flush}
        className="pl-10"
      />
    </form>
  );
}
