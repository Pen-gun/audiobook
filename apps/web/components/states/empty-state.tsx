import type { ReactNode } from "react";

// Design system §9: one serif sentence, one small line, at most one button. No illustration.
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <p className="text-h3 font-serif font-medium">{title}</p>
      <p className="text-small text-muted-foreground max-w-prose">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
