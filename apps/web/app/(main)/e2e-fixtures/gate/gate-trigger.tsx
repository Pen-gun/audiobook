"use client";

import { Button } from "@/components/ui/button";
import { useRequireListener } from "@/features/auth/hooks/use-gate";

export function GateTrigger() {
  const requireListener = useRequireListener();
  return <Button onClick={() => void requireListener("play")}>Open gate</Button>;
}
