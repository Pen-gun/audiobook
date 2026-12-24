import type { AdminBook, CreateBookBody, UpdateBookBody } from "@audiobook/shared";
import { z } from "zod";

export const MAX_GENRES = 5;
export const DESCRIPTION_MAX = 5000;
const TOO_LONG = "Use 200 characters or fewer.";
const YEAR = "Enter a year between 0 and 2100.";

/**
 * The details form. The same limits as `createBookBody` in @audiobook/shared, with the messages people see and
 * text inputs for what the API takes as null or a number. That schema's runtime stays out of the client bundle.
 */
export const bookFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(200, TOO_LONG),
  authorName: z.string().trim().min(1, "Enter the author.").max(200, TOO_LONG),
  narrator: z.string().trim().max(200, TOO_LONG),
  description: z.string().trim().max(DESCRIPTION_MAX, "Use 5000 characters or fewer."),
  language: z.string().min(1).max(35),
  publishedYear: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,4}$/.test(v) && Number(v) <= 2100), YEAR),
  genreIds: z.array(z.string()).max(MAX_GENRES),
  accessLevel: z.enum(["FREE", "PREMIUM"]),
});
export type FormValues = z.infer<typeof bookFormSchema>;

export const EMPTY_FORM: FormValues = {
  title: "",
  authorName: "",
  narrator: "",
  description: "",
  language: "en",
  publishedYear: "",
  genreIds: [],
  accessLevel: "FREE",
};

export function toFormValues(book: AdminBook): FormValues {
  return {
    title: book.title,
    authorName: book.authorName,
    narrator: book.narrator ?? "",
    description: book.description ?? "",
    language: book.language,
    publishedYear: book.publishedYear === null ? "" : String(book.publishedYear),
    genreIds: book.genres.map((g) => g.id),
    accessLevel: book.accessLevel,
  };
}

/** Every field as the API takes it: an empty optional one is null, which is what clears it. */
export function toCreateBody(values: FormValues): CreateBookBody {
  const text = (v: string) => v.trim() || null;
  const year = values.publishedYear.trim();
  return {
    title: values.title.trim(),
    authorName: values.authorName.trim(),
    narrator: text(values.narrator),
    description: text(values.description),
    language: values.language,
    publishedYear: year ? Number(year) : null,
    genreIds: values.genreIds,
    accessLevel: values.accessLevel,
  };
}

export type DirtyFields = Partial<Record<keyof FormValues, boolean>>;

/** Only the changed fields, so a save never writes back a value someone else changed meanwhile. */
export function toPatch(dirty: DirtyFields, values: FormValues): UpdateBookBody {
  return Object.fromEntries(Object.entries(toCreateBody(values)).filter(([key]) => dirty[key as keyof FormValues]));
}

function same(a: FormValues[keyof FormValues], b: FormValues[keyof FormValues]): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return a === b;
  return a.length === b.length && a.every((id) => b.includes(id)); // the order of genres means nothing
}

export function dirtyFields(values: FormValues, saved: FormValues): DirtyFields {
  const dirty: DirtyFields = {};
  for (const key of Object.keys(saved) as (keyof FormValues)[]) if (!same(values[key], saved[key])) dirty[key] = true;
  return dirty;
}
