import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { stacked } from "@/features/admin/stacked-table";
import type { LibrivoxSearchResult } from "@/lib/api-types";
import { formatCount, formatDuration } from "@/lib/format";
import { languageName } from "@/lib/languages";
import { cn } from "@/lib/utils";

export type RowState = "import" | "starting" | "queued" | "imported";

const WORDS = { starting: "Starting…", queued: "Queued", imported: "Imported" } as const;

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
    <TableRow className={stacked.row}>
      <TableCell className={cn(stacked.cell, "break-words")}>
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
        {state === "import" ? (
          <Button
            variant="secondary"
            size="sm"
            className="max-md:w-full"
            aria-label={`Import ${result.title}`}
            onClick={onImport}
          >
            Import
          </Button>
        ) : (
          <span role="status" className="text-muted-foreground">
            {WORDS[state]}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}
