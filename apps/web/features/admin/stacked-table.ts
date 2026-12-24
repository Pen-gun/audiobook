/**
 * Classes that turn a shadcn Table into a stacked list below `md`: one row is one block, its cells one under
 * the other, no header row. One set of elements for both sizes, so nothing is in the page twice.
 * `inlineRow` with `lead` on the first cell keeps a row short: the first cell has a line of its own, and the
 * others share the next one.
 */
export const stacked = {
  table: "max-md:block",
  header: "max-md:hidden",
  body: "max-md:block",
  row: "max-md:flex max-md:h-auto max-md:flex-col max-md:items-start max-md:gap-1.5 max-md:py-3",
  inlineRow:
    "max-md:flex max-md:h-auto max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1.5 max-md:py-3",
  lead: "max-md:w-full",
  cell: "whitespace-normal max-md:block max-md:max-w-full max-md:p-0",
} as const;
