"use client";

import { useMediaQuery as useMediaQueryBase } from "usehooks-ts";

/** Tracks a CSS media query. Returns false on the server and on first render, then the real value. */
export function useMediaQuery(query: string): boolean {
  return useMediaQueryBase(query, { defaultValue: false, initializeWithValue: false });
}
