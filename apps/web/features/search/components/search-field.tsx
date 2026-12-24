"use client";

import { Search, X } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useDebounceCallback } from "usehooks-ts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { clean, Q_MAX } from "../browse-query";

const TYPING_DELAY_MS = 300;

/**
 * The search box. What is typed is local state, so the URL (and with it the search) lags it by the debounce and
 * a trim never eats a typed space. `q` follows the URL when something else changes it (Back, Clear all, a shared
 * link), but never replaces text the user is typing.
 */
export function SearchField({
  q,
  setQ,
  placeholder = "Search by title, author or narrator",
  className,
}: {
  q: string | null;
  setQ: (value: string | null) => unknown;
  placeholder?: string;
  /** Classes for the input. */
  className?: string;
}) {
  const [text, setText] = useState(q ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  // The last value this field put into the URL: `q` equal to it is our own write coming back.
  const written = useRef(q);

  // The latest setter, so a write queued before a render that changed it still goes through the current one and
  // `write` (and with it the debounced function and its pending call) keeps one identity.
  const setQRef = useRef(setQ);
  useEffect(() => {
    setQRef.current = setQ;
  }, [setQ]);

  const write = useCallback((value: string) => {
    const next = clean(value, Q_MAX);
    written.current = next;
    void setQRef.current(next);
  }, []);
  const writeSoon = useDebounceCallback(write, TYPING_DELAY_MS);

  useEffect(() => {
    if (q === written.current) return;
    written.current = q;
    writeSoon.cancel();
    setText(q ?? "");
  }, [q, writeSoon]);

  // `?focus=search` (the phone search link) focuses the field and is removed, without a history entry. Pressing
  // the link again while already here sets it again, so it focuses again.
  const [focus, setFocus] = useQueryState("focus", parseAsStringLiteral(["search"]));
  useEffect(() => {
    if (focus !== "search") return;
    inputRef.current?.focus();
    void setFocus(null, { history: "replace" });
  }, [focus, setFocus]);

  function commit(event: FormEvent) {
    event.preventDefault();
    writeSoon.cancel();
    write(text);
  }

  function clear() {
    writeSoon.cancel();
    setText("");
    write("");
    inputRef.current?.focus();
  }

  return (
    <form role="search" onSubmit={commit} className="relative">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        type="search"
        aria-label="Search books"
        placeholder={placeholder}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          writeSoon(event.target.value);
        }}
        // Leaving the field ends the typing. A write still waiting would land after a link pressed next, and
        // changing the URL then cancels that navigation.
        onBlur={writeSoon.flush}
        className={cn("h-12 pr-12 pl-11 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-cancel-button]:appearance-none", className)}
      />
      {text ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Clear search"
          onClick={clear}
          className="absolute top-1/2 right-2 -translate-y-1/2"
        >
          <X aria-hidden />
        </Button>
      ) : null}
    </form>
  );
}
