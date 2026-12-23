import { expect, it } from "vitest";
import { qk } from "./query-keys";

it("matches the spec table", () => {
  expect(qk.me).toEqual(["me"]);
  expect(qk.permissions).toEqual(["me", "permissions"]);
  expect(qk.home).toEqual(["home"]);
  expect(qk.books.list({ q: "x" })).toEqual(["books", "list", { q: "x" }]);
  expect(qk.books.detail("s")).toEqual(["books", "detail", "s"]);
  expect(qk.genres(true)).toEqual(["genres", { all: true }]);
  expect(qk.progress.book("b")).toEqual(["progress", "b"]);
  expect(qk.progress.list("done")).toEqual(["progress", "list", "done"]);
  expect(qk.library.shelf("s")).toEqual(["library", "s"]);
  expect(qk.library.saved("b")).toEqual(["library", "saved", "b"]);
  expect(qk.bookmarks("b")).toEqual(["bookmarks", "b"]);
  expect(qk.reviews.list("b")).toEqual(["reviews", "b"]);
  expect(qk.reviews.mine("b")).toEqual(["reviews", "mine", "b"]);
  expect(qk.admin.books.list({ p: 1 })).toEqual(["admin", "books", { p: 1 }]);
  expect(qk.admin.books.detail("i")).toEqual(["admin", "book", "i"]);
  expect(qk.admin.users.list("q")).toEqual(["admin", "users", "q"]);
  expect(qk.admin.users.detail("i")).toEqual(["admin", "user", "i"]);
  expect(qk.admin.roles).toEqual(["admin", "roles"]);
  expect(qk.admin.permissions).toEqual(["admin", "permissions"]);
  expect(qk.admin.imports.list).toEqual(["admin", "imports"]);
  expect(qk.admin.librivox("q")).toEqual(["admin", "librivox", "q"]);
});
