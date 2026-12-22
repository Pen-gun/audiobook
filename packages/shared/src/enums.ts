import { z } from "zod";

export const BookStatus = ["DRAFT", "PENDING", "PUBLISHED", "ARCHIVED"] as const;
export type BookStatus = (typeof BookStatus)[number];
export const bookStatusSchema = z.enum(BookStatus);

export const AccessLevel = ["FREE", "PREMIUM"] as const;
export type AccessLevel = (typeof AccessLevel)[number];
export const accessLevelSchema = z.enum(AccessLevel);

export const BookSource = ["UPLOAD", "LIBRIVOX"] as const;
export type BookSource = (typeof BookSource)[number];
export const bookSourceSchema = z.enum(BookSource);

export const ImportStatus = ["QUEUED", "RUNNING", "DONE", "FAILED"] as const;
export type ImportStatus = (typeof ImportStatus)[number];
export const importStatusSchema = z.enum(ImportStatus);
