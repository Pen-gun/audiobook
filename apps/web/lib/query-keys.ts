/** Params as a stable key part: null, undefined and empty entries dropped, keys sorted. */
function stableParams(params: unknown): unknown {
  if (params === null || typeof params !== "object" || Array.isArray(params)) return params;
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== null && v !== undefined && v !== "")
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

export const qk = {
  me: ["me"] as const,
  permissions: ["me", "permissions"] as const,
  home: ["home"] as const,
  books: {
    // Plain list queries only: an infinite query holds a different data shape and appends its own key part.
    list: (params: unknown) => ["books", "list", stableParams(params)] as const,
    detail: (slug: string) => ["books", "detail", slug] as const,
  },
  genres: (all: boolean) => ["genres", { all }] as const,
  progress: {
    book: (bookId: string) => ["progress", bookId] as const,
    list: (status: unknown) => ["progress", "list", status] as const,
  },
  library: {
    shelf: (shelf: string) => ["library", shelf] as const,
    saved: (bookId: string) => ["library", "saved", bookId] as const,
  },
  bookmarks: (bookId: string) => ["bookmarks", bookId] as const,
  reviews: {
    list: (bookId: string) => ["reviews", bookId] as const,
    mine: (bookId: string) => ["reviews", "mine", bookId] as const,
  },
  admin: {
    books: {
      list: (params: unknown) => ["admin", "books", params] as const,
      detail: (id: string) => ["admin", "book", id] as const,
    },
    users: {
      list: (q: unknown) => ["admin", "users", q] as const,
      detail: (id: string) => ["admin", "user", id] as const,
    },
    roles: ["admin", "roles"] as const,
    permissions: ["admin", "permissions"] as const,
    imports: { list: ["admin", "imports"] as const },
    librivox: (q: unknown) => ["admin", "librivox", q] as const,
  },
};
