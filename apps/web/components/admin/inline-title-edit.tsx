"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * An input that replaces a title while it is renamed. Enter or Save calls `onSave` with the trimmed text,
 * Esc or Cancel calls `onCancel`. The parent closes the editor when `onSave` resolves. When it rejects, the
 * text stays and the error's message shows under the input. A save already in flight blocks a second one.
 */
export function InlineTitleEdit({
  value,
  maxLength,
  onSave,
  onCancel,
  helper,
  label = "Title",
  emptyMessage = "Enter a title.",
}: {
  value: string;
  maxLength: number;
  onSave: (value: string) => Promise<void>;
  onCancel: () => void;
  /** Hint under the input while editing. */
  helper?: ReactNode;
  /** Accessible name of the input. */
  label?: string;
  emptyMessage?: string;
}) {
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const id = useId();
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  async function save() {
    if (busy.current) return;
    const next = text.trim();
    if (!next) return setError(emptyMessage);
    if (next === value) return onCancel();
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      await onSave(next);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Couldn't save. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // Enter that confirms an IME candidate (Japanese, Chinese, Korean) is not "save".
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      void save();
    } else if (e.key === "Escape" && !busy.current) {
      e.preventDefault();
      e.stopPropagation(); // so an enclosing dialog or menu does not also close
      onCancel();
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input
          autoFocus
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={[helper ? helperId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined}
          maxLength={maxLength}
          value={text}
          readOnly={pending}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1"
        />
        <Button type="button" size="sm" loading={pending} onClick={() => void save()}>
          Save
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {helper ? (
        <p id={helperId} className="text-small text-muted-foreground">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-small text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
