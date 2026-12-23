"use client";

import { AudioEngine } from "./audio-engine";

// S6 builds the player bar here. Keep the name and no-props signature.
export function PlayerHost() {
  return <AudioEngine />;
}
