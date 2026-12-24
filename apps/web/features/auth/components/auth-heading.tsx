export function AuthHeading({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-h2 md:text-h1">{title}</h1>
      {sub ? <p className="text-body text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
