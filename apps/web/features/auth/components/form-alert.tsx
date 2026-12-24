"use client";

import { useEffect, useRef } from "react";

/**
 * Form-level error. Focus moves to it whenever `message` changes to a non-null value.
 * The same text shown twice in a row is not a change, so the form must set the message
 * to null when a submit starts and set it again on failure; that makes a repeat failure refocus.
 */
export function FormAlert({ message }: { message: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);

  if (!message) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-md border border-destructive px-3 py-2 text-small text-destructive"
    >
      {message}
    </div>
  );
}
