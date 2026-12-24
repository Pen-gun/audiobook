"use client";

import { useCallback, useState } from "react";
import { useTimeout } from "usehooks-ts";

/** A one-shot cooldown: `start()` sets `cooling` until `ms` have passed. Starting while cooling changes nothing. */
export function useCooldown(ms: number): { cooling: boolean; start: () => void } {
  const [cooling, setCooling] = useState(false);
  const start = useCallback(() => setCooling(true), []);
  useTimeout(() => setCooling(false), cooling ? ms : null);
  return { cooling, start };
}
