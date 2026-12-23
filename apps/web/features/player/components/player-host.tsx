"use client";

import { useProgressSync } from "../hooks/use-progress-sync";
import { AudioEngine } from "./audio-engine";

// S6 builds the player bar here. Keep the name and no-props signature.
export function PlayerHost() {
  useProgressSync();
  return <AudioEngine />;
}
