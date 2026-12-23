import type { StreamUrl } from "@audiobook/shared";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** Fetches a short-lived audio URL. Never cached: URLs expire. */
export function fetchStreamUrl(chapterId: string): Promise<StreamUrl> {
  return unwrap<StreamUrl>(client.api.chapters[":id"].stream.$get({ param: { id: chapterId } }));
}
