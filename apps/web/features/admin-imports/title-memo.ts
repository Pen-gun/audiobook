import { onIdentityChange } from "@/features/access-control/api/apply-identity";

const titles = new Map<string, string>();
onIdentityChange(() => titles.clear());

/**
 * Titles of the imports started in this tab. The API knows a job's title only once it runs, so until then the
 * job list takes it from here.
 */
export const titleMemo = {
  set: (externalId: string, title: string): void => void titles.set(externalId, title),
  get: (externalId: string): string | undefined => titles.get(externalId),
};
