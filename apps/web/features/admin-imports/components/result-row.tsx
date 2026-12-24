import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { stacked } from "@/features/admin/stacked-table";
import type { LibrivoxSearchResult } from "@/lib/api-types";
import { formatCount, formatDuration } from "@/lib/format";
import { languageName } from "@/lib/languages";
import { cn } from "@/lib/utils";

export type RowState = "import" | "starting" | "queued" | "imported";

export const WORDS = { starting: "Starting…", queued: "Queued", imported: "Imported" } as const;

/** LibriVox sends names ("English"); a code would go through the app's own list. */
function language(value: string): string {
  if (!value) return "—";
  return value.length <= 3 ? languageName(value) : value;
}

export function ResultRow({
  result,
  state,
  onImport,
}: {
  result: LibrivoxSearchResult;
  state: RowState;
  onImport: () => void;
}) {
  return (
    <TableRow className={stacked.inlineRow}>
      <TableCell className={cn(stacked.cell, stacked.lead, "break-words")}>
        <p className="font-medium">{result.title}</p>
        <p className="text-muted-foreground">{result.authors}</p>
      </TableCell>
      <TableCell className={stacked.cell}>{language(result.language)}</TableCell>
      <TableCell className={cn(stacked.cell, "tabular-nums md:text-right md:whitespace-nowrap")}>
        {formatDuration(result.totalTimeSecs)}
      </TableCell>
      <TableCell className={cn(stacked.cell, "tabular-nums md:text-right")}>
        {formatCount(result.sectionCount)}
        <span className="md:hidden"> {result.sectionCount === 1 ? "section" : "sections"}</span>
      </TableCell>
      <TableCell className={cn(stacked.cell, "max-md:w-full md:w-32 md:text-right")}>
        {/* One button in every state, so keyboard focus stays in the row while the import moves on. */}
        <Button
          variant={state === "import" ? "secondary" : "ghost"}
          size="sm"
          aria-disabled={state !== "import" || undefined}
          aria-label={state === "import" ? `Import ${result.title}` : `${WORDS[state]}: ${result.title}`}
          className="max-md:w-full aria-disabled:cursor-default aria-disabled:text-muted-foreground aria-disabled:hover:bg-transparent aria-disabled:active:scale-100"
          onClick={() => {
            if (state === "import") onImport();
          }}
        >
          {state === "import" ? "Import" : WORDS[state]}
        </Button>
      </TableCell>
    </TableRow>
  );
}
