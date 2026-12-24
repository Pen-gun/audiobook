import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

export function fetchHome() {
  return unwrap(client.api.home.$get());
}
