import { client } from "./rpc";

// Compile-only: the route's param is `slug`, not `id`.
export function wrongParam() {
  // @ts-expect-error wrong param name
  return client.api.books[":slug"].$get({ param: { id: "x" } });
}
