"use client";

import type { AdminChapter } from "@audiobook/shared";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useId, useRef, type ReactNode } from "react";

export const movedTo = (title: string, position: number) => `${title} moved to position ${position}.`;

/** The chapters as a list that can be dragged with a pointer, or with Space and the arrow keys. */
export function SortableList({
  chapters,
  busy,
  onMove,
  children,
}: {
  chapters: AdminChapter[];
  busy: boolean;
  onMove: (id: string, toIndex: number) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    // A few pixels first, so a plain click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const index = (id: UniqueIdentifier) => chapters.findIndex((c) => c.id === id);
  const title = (id: UniqueIdentifier) => chapters[index(id)]?.title ?? "Chapter";
  // dnd-kit reports "over" its own place right after the pick-up, which would cut that announcement off.
  const lastOver = useRef<UniqueIdentifier | null>(null);
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      lastOver.current = active.id;
      return `Picked up ${title(active.id)}. It is at position ${index(active.id) + 1} of ${chapters.length}.`;
    },
    onDragOver: ({ active, over }) => {
      if (!over || over.id === lastOver.current) return undefined;
      lastOver.current = over.id;
      return movedTo(title(active.id), index(over.id) + 1);
    },
    onDragEnd: ({ active, over }) => (over ? movedTo(title(active.id), index(over.id) + 1) : undefined),
    onDragCancel: ({ active }) => `Reordering cancelled. ${movedTo(title(active.id), index(active.id) + 1)}`,
  };

  return (
    <DndContext
      id={useId()} // its own counter differs between the server and the browser
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: "Press Space to pick up the chapter, the arrow keys to move it, Space to drop it, or Escape to cancel.",
        },
      }}
      onDragEnd={({ active, over }) => {
        if (over) onMove(String(active.id), index(over.id));
      }}
    >
      <SortableContext items={chapters.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ul role="list" aria-label="Chapters" aria-busy={busy || undefined}>
          {children}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
