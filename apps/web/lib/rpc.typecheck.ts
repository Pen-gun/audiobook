import { expectTypeOf } from "vitest";
import { client } from "./rpc";
import { unwrap } from "./unwrap";

// Compile-only: the route's param is `slug`, not `id`.
export function wrongParam() {
  // @ts-expect-error wrong param name
  return client.api.books[":slug"].$get({ param: { id: "x" } });
}

// Compile-only: unwrap infers the success `data` type from the hono response.
export async function inferredUnwrap() {
  const data = await unwrap(client.api.books[":slug"].$get({ param: { slug: "x" } }));
  expectTypeOf(data.book.slug).toEqualTypeOf<string>();
  return data.book.slug;
}

// Compile-only: an untyped plain Response infers `unknown`, not `any`.
export async function plainResponseIsUnknown() {
  const data = await unwrap(new Response());
  expectTypeOf(data).toEqualTypeOf<unknown>();
  return data;
}
