"use client";

import { Button } from "@/components/ui/button";
import { usePlayBook } from "@/features/player/api/use-play-book";

export function PlayTrigger() {
  const { playBook } = usePlayBook();
  return <Button onClick={() => void playBook({ slug: "the-silent-signal" })}>Play book</Button>;
}
