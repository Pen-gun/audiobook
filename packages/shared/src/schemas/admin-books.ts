import { z } from "zod";
import { accessLevelSchema, bookStatusSchema } from "../enums.js";

// Base shape has no defaults so that .partial() never injects them into PATCH bodies.
const bookFields = z.object({
  title: z.string().min(1).max(200),
  authorName: z.string().min(1).max(200),
  // nullable so PATCH can clear them.
  narrator: z.string().max(200).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  language: z.string().max(35),
  publishedYear: z.number().int().min(0).max(2100).nullable().optional(),
  genreIds: z.array(z.string()).max(5),
  accessLevel: accessLevelSchema,
});

export const createBookBody = bookFields.extend({
  language: z.string().default("en"),
  genreIds: z.array(z.string()).max(5).default([]),
  accessLevel: accessLevelSchema.default("FREE"),
});
export type CreateBookBody = z.infer<typeof createBookBody>;

export const updateBookBody = bookFields.partial().extend({
  coverKey: z.string().max(512).nullable().optional(),
});
export type UpdateBookBody = z.infer<typeof updateBookBody>;

export const setBookStatusBody = z.object({ status: bookStatusSchema });
export type SetBookStatusBody = z.infer<typeof setBookStatusBody>;

export const createChapterBody = z
  .object({
    title: z.string().min(1).max(200),
    durationSec: z.number().int().min(1).max(86400),
    audioKey: z.string().min(1).optional(),
    externalAudioUrl: z
      .url()
      .refine((u) => /^https?:\/\//i.test(u), "externalAudioUrl must be an http or https URL")
      .optional(),
  })
  .refine((v) => (v.audioKey !== undefined) !== (v.externalAudioUrl !== undefined), {
    message: "Provide exactly one of audioKey or externalAudioUrl",
    path: ["audioKey"],
  });
export type CreateChapterBody = z.infer<typeof createChapterBody>;

export const reorderChaptersBody = z.object({
  chapterIds: z.array(z.string()).min(1),
});
export type ReorderChaptersBody = z.infer<typeof reorderChaptersBody>;
