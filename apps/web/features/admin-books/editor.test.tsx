import type { AdminBook, BookStatus, PermissionKey, Permissions } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { adminBookFixture } from "@/test/fixtures/admin-book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: h.push, replace: h.replace }),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("sonner", () => ({ toast: h.toast }));

import { bookAbilities } from "./abilities";
import { BookEditor } from "./components/book-editor";
import { DetailsCard } from "./components/details-card";
import { toFormValues, toPatch } from "./to-patch";

const SUPER: Permissions = { isSuperAdmin: true, permissions: [] };
const holder = (...permissions: PermissionKey[]): Permissions => ({ isSuperAdmin: false, permissions });

let qc: QueryClient;
let patches: unknown[];
/** The book as the mock API holds it. */
let stored: AdminBook;

function renderWith(ui: ReactElement) {
  return { user: userEvent.setup(), ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>) };
}

function setup(over: Partial<AdminBook> = {}, permissions = SUPER, meId = "u1", beforeRender = () => {}) {
  stored = { ...adminBookFixture, ...over };
  server.use(
    http.get(`${API}/me`, () => ok({ user: { id: meId, name: "Ada" }, roles: [] })),
    http.get(`${API}/me/permissions`, () => ok(permissions)),
    http.get(`${API}/admin/books/b1`, () => ok({ book: stored })),
    http.patch(`${API}/admin/books/b1`, async ({ request }) => {
      const body = (await request.json()) as Partial<AdminBook>;
      patches.push(body);
      stored = { ...stored, ...body };
      return ok({ book: stored });
    }),
    http.get(`${API}/genres`, () =>
      ok({ genres: ["Fiction", "History", "Poetry", "Drama", "Science", "Travel"].map((name, i) => ({ id: `g${i + 1}`, name, slug: name.toLowerCase(), bookCount: 0 })) }),
    ),
  );
  qc.setQueryData(qk.admin.books.detail("b1"), stored);
  beforeRender();
  return renderWith(<BookEditor id="b1" access={{ meId, permissions }} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  patches = [];
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  // jsdom has neither, and Radix Select calls both.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});

describe("bookAbilities", () => {
  const book = (over: Partial<AdminBook> = {}) => ({ ...adminBookFixture, ...over });

  it("own applies to the owner only, any to every book", () => {
    expect(bookAbilities(holder("book:update:own"), "u1", book()).canEdit).toBe(true);
    expect(bookAbilities(holder("book:update:own"), "u2", book()).canEdit).toBe(false);
    expect(bookAbilities(holder("book:update:any"), "u2", book()).canEdit).toBe(true);
    expect(bookAbilities(holder("book:delete:own"), "u1", book()).canArchive).toBe(true);
    expect(bookAbilities(holder("book:delete:own"), "u2", book()).canArchive).toBe(false);
    expect(bookAbilities(holder("book:delete:any"), "u2", book()).canArchive).toBe(true);
  });

  it("deleting and editing do not imply each other", () => {
    expect(bookAbilities(holder("book:update:any"), "u1", book()).canArchive).toBe(false);
    expect(bookAbilities(holder("book:delete:any"), "u1", book()).canEdit).toBe(false);
  });

  it("a publisher can only publish", () => {
    expect(bookAbilities(holder("book:publish"), "u1", book())).toEqual({
      canEdit: false,
      canArchive: false,
      canPublish: true,
      canDeletePermanently: false,
    });
  });

  it("only a super admin deletes permanently, and only an archived book", () => {
    expect(bookAbilities(SUPER, "u2", book({ status: "ARCHIVED" }))).toEqual({
      canEdit: true,
      canArchive: true,
      canPublish: true,
      canDeletePermanently: true,
    });
    for (const status of ["DRAFT", "PENDING", "PUBLISHED"] satisfies BookStatus[])
      expect(bookAbilities(SUPER, "u1", book({ status })).canDeletePermanently).toBe(false);
    expect(
      bookAbilities(holder("book:delete:any", "book:delete:own", "book:update:any"), "u1", book({ status: "ARCHIVED" }))
        .canDeletePermanently,
    ).toBe(false);
  });
});

describe("toPatch", () => {
  const values = { ...toFormValues(adminBookFixture), narrator: "", description: "  ", publishedYear: "" };

  it("empty optional fields become null", () => {
    expect(toPatch({ narrator: true }, values)).toEqual({ narrator: null });
    expect(toPatch({ description: true, publishedYear: true }, values)).toEqual({
      description: null,
      publishedYear: null,
    });
  });

  it("sends only dirty fields, with the year as a number", () => {
    expect(toPatch({}, values)).toEqual({});
    expect(toPatch({ title: false, publishedYear: true }, { ...values, publishedYear: "1844" })).toEqual({
      publishedYear: 1844,
    });
    expect(toPatch({ genreIds: true, accessLevel: true }, values)).toEqual({ genreIds: ["g1"], accessLevel: "FREE" });
  });
});

describe("DetailsCard, new book", () => {
  function renderNew(posts: unknown[] = []) {
    server.use(
      http.get(`${API}/me`, () => ok({ user: { id: "u1", name: "Ada" }, roles: [] })),
      http.get(`${API}/me/permissions`, () => ok(SUPER)),
      http.get(`${API}/genres`, () => ok({ genres: [] })),
      http.post(`${API}/admin/books`, async ({ request }) => {
        posts.push(await request.json());
        return ok({ book: { ...adminBookFixture, id: "new-id" } }, 201);
      }),
    );
    return { posts, ...renderWith(<DetailsCard canEdit />) };
  }

  it("create redirects", async () => {
    const { user, posts } = renderNew();
    expect(screen.getByText("You can add a cover and chapters after you create the book.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Title"), "  Walden ");
    await user.type(screen.getByLabelText("Author"), "Henry Thoreau");
    await user.click(screen.getByRole("button", { name: "Create book" }));
    await waitFor(() => expect(h.replace).toHaveBeenCalledExactlyOnceWith("/admin/books/new-id"));
    expect(posts).toEqual([
      {
        title: "Walden",
        authorName: "Henry Thoreau",
        narrator: null,
        description: null,
        language: "en",
        publishedYear: null,
        genreIds: [],
        accessLevel: "FREE",
      },
    ]);
    expect(h.toast).toHaveBeenCalledWith("Book created. Add chapters next.");
    expect(fireEvent(window, new Event("beforeunload", { cancelable: true }))).toBe(true);
  });

  it("validation messages", async () => {
    const { user, posts } = renderNew();
    await user.type(screen.getByLabelText("Year first published (optional)"), "2101");
    await user.click(screen.getByRole("button", { name: "Create book" }));
    expect(await screen.findByText("Enter a title.")).toBeInTheDocument();
    expect(screen.getByText("Enter the author.")).toBeInTheDocument();
    expect(screen.getByText("Enter a year between 0 and 2100.")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveFocus();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "x".repeat(201) } });
    expect(await screen.findByText("Use 200 characters or fewer.")).toBeInTheDocument();
    expect(posts).toHaveLength(0);
  });

  it("a create that finishes after the page was left does not navigate", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let asked = false;
    const { user, unmount } = renderNew();
    server.use(
      http.post(`${API}/admin/books`, async () => {
        asked = true;
        await gate;
        return ok({ book: { ...adminBookFixture, id: "new-id" } }, 201);
      }),
    );
    await user.type(screen.getByLabelText("Title"), "Walden");
    await user.type(screen.getByLabelText("Author"), "Thoreau");
    await user.click(screen.getByRole("button", { name: "Create book" }));
    await waitFor(() => expect(asked).toBe(true));
    unmount();
    release();
    await waitFor(() => expect(h.toast).toHaveBeenCalled());
    expect(h.replace).not.toHaveBeenCalled();
  });

  it("a refused create says so and keeps what was typed", async () => {
    const { user } = renderNew();
    server.use(http.post(`${API}/admin/books`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await user.type(screen.getByLabelText("Title"), "Walden");
    await user.type(screen.getByLabelText("Author"), "Thoreau");
    await user.click(screen.getByRole("button", { name: "Create book" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    expect(screen.getByLabelText("Title")).toHaveValue("Walden");
    expect(h.replace).not.toHaveBeenCalled();
  });
});

describe("BookEditor details", () => {
  const save = () => screen.getByRole("button", { name: "Save changes" });

  it("save disabled until dirty, then success toast", async () => {
    const { user } = setup();
    expect(save()).toBeDisabled();
    await user.clear(screen.getByLabelText("Narrator (optional)"));
    expect(save()).toBeEnabled();
    await user.click(save());
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith("Changes saved."));
    expect(patches).toEqual([{ narrator: null }]);
    await waitFor(() => expect(save()).toBeDisabled());
    // Saved, so neither the tab nor a link asks any more.
    expect(fireEvent(window, new Event("beforeunload", { cancelable: true }))).toBe(true);
  });

  it("an old value over the limit does not block a change to another field", async () => {
    const { user } = setup({ title: "x".repeat(201), authorName: "" });
    await user.type(screen.getByLabelText("Narrator (optional)"), "!");
    await user.click(save());
    await waitFor(() => expect(patches).toEqual([{ narrator: "Nora Narrator!" }]));
  });

  it("a changed field is still checked", async () => {
    const { user } = setup();
    await user.clear(screen.getByLabelText("Title"));
    await user.click(save());
    expect(await screen.findByText("Enter a title.")).toBeInTheDocument();
    expect(patches).toEqual([]);
  });

  it("typing a value back is not a change", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Title"), "x");
    expect(save()).toBeEnabled();
    await user.type(screen.getByLabelText("Title"), "{Backspace}");
    expect(save()).toBeDisabled();
  });

  it("a failed save keeps the edits and shows the API's message", async () => {
    const { user } = setup();
    server.use(http.patch(`${API}/admin/books/b1`, () => fail(400, "Unknown genre id", "INVALID_GENRE")));
    await user.type(screen.getByLabelText("Title"), "!");
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("Unknown genre id");
    expect(screen.getByLabelText("Title")).toHaveValue("The Silent Signal!");
    expect(qc.getQueryData<AdminBook>(qk.admin.books.detail("b1"))?.title).toBe("The Silent Signal");
    expect(save()).toBeEnabled();
  });

  it("a refetch updates untouched fields and keeps edited ones", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Title"), "!");
    stored = { ...stored, title: "Renamed elsewhere", narrator: "New Voice" };
    await qc.invalidateQueries({ queryKey: qk.admin.books.detail("b1") });
    await waitFor(() => expect(screen.getByLabelText("Narrator (optional)")).toHaveValue("New Voice"));
    expect(screen.getByLabelText("Title")).toHaveValue("The Silent Signal!");
    await user.click(save());
    await waitFor(() => expect(patches).toEqual([{ title: "The Silent Signal!" }]));
  });

  it("genre cap", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Add genres" }));
    for (const name of ["History", "Poetry", "Drama", "Science"])
      await user.click(await screen.findByRole("checkbox", { name }));
    expect(screen.getByText("You can pick up to 5 genres.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Travel" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Fiction" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Manage genres" })).toHaveAttribute("target", "_blank");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Remove Fiction" }));
    await user.click(save());
    await waitFor(() => expect(patches).toEqual([{ genreIds: ["g2", "g3", "g4", "g5"] }]));
  });

  it("genres error offers a retry", async () => {
    const { user } = setup({}, holder("book:update:any"), "u1", () =>
      server.use(http.get(`${API}/genres`, () => fail(500, "x"), { once: true })),
    );
    await user.click(screen.getByRole("button", { name: "Add genres" }));
    expect(await screen.findByText("Couldn't load genres")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox", { name: "Fiction" })).toBeChecked();
    expect(screen.queryByRole("link", { name: "Manage genres" })).toBeNull();
  });

  it("keeps a language outside the list", async () => {
    const { user } = setup({ language: "la" });
    expect(screen.getByRole("combobox", { name: "Language" })).toHaveTextContent("la");
    await user.type(screen.getByLabelText("Title"), "!");
    await user.click(save());
    await waitFor(() => expect(patches).toEqual([{ title: "The Silent Signal!" }]));
  });

  it("read-only for publisher", async () => {
    setup({}, holder("book:publish"), "u2");
    expect(screen.getByText("You can review and publish this book, but not edit it.")).toBeInTheDocument();
    for (const label of ["Title", "Author", "Narrator (optional)", "Description (optional)"])
      expect(screen.getByLabelText(label)).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Language" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Free" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add genres" })).toBeNull();
  });

  it("another user in this tab never gets the first one's controls", async () => {
    setup({}, SUPER, "u1");
    expect(save()).toBeInTheDocument();
    await waitFor(() => expect(qc.getQueryData(qk.permissions)).toBeDefined());
    // Signed in as someone else in a second tab: their permissions have not loaded yet.
    server.use(http.get(`${API}/me/permissions`, () => new Promise<never>(() => {})));
    qc.removeQueries({ queryKey: qk.permissions });
    act(() => qc.setQueryData(qk.me, { user: { id: "u2", name: "Bo" }, roles: [] }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Archive book" })).toBeNull();
    expect(screen.getByLabelText("Title")).toBeDisabled();
  });

  it.each([403, 404])("a refetch answered with %i hides the cached book", async (status) => {
    setup();
    server.use(http.get(`${API}/admin/books/b1`, () => fail(status, "x")));
    await qc.invalidateQueries({ queryKey: qk.admin.books.detail("b1") });
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Title")).toBeNull();
  });

  it("any other refetch error keeps the book", async () => {
    setup();
    server.use(http.get(`${API}/admin/books/b1`, () => fail(500, "x")));
    await qc.invalidateQueries({ queryKey: qk.admin.books.detail("b1") });
    await waitFor(() => expect(qc.getQueryState(qk.admin.books.detail("b1"))?.status).toBe("error"));
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
  });

  it("keeps the server's permissions when the live ones cannot be read", async () => {
    setup({}, SUPER, "u1", () => server.use(http.get(`${API}/me/permissions`, () => fail(500, "x"))));
    await waitFor(() => expect(qc.getQueryState(qk.permissions)?.status).toBe("error"));
    await waitFor(() => expect(qc.isFetching()).toBe(0));
    expect(save()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive book" })).toBeInTheDocument();
  });

  it("a refused save reads the permissions again", async () => {
    const { user } = setup();
    await waitFor(() => expect(qc.getQueryData(qk.permissions)).toBeDefined());
    server.use(
      http.patch(`${API}/admin/books/b1`, () => fail(403, "Forbidden", "FORBIDDEN")),
      http.get(`${API}/me/permissions`, () => ok(holder("book:publish"))),
    );
    await user.type(screen.getByLabelText("Title"), "!");
    await user.click(save());
    expect(await screen.findByText("You can review and publish this book, but not edit it.")).toBeInTheDocument();
  });

  it("shows not found when the API stops serving the book", async () => {
    setup();
    server.use(http.get(`${API}/admin/books/b1`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await qc.resetQueries({ queryKey: qk.admin.books.detail("b1") });
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });
});

describe("unsaved changes", () => {
  describe("Back", () => {
    // jsdom has no Navigation API.
    const navigation = Object.assign(new EventTarget(), {
      traverseTo: vi.fn(() => ({ committed: Promise.resolve(), finished: Promise.resolve() })),
    });
    beforeEach(() => {
      navigation.traverseTo.mockClear();
      Object.defineProperty(window, "navigation", { value: navigation, configurable: true });
    });
    afterEach(() => {
      Reflect.deleteProperty(window, "navigation");
    });
    /** False when the page stopped it. */
    const goBack = (url = "/admin/other", navigationType = "traverse") =>
      fireEvent(
        navigation as unknown as Window,
        Object.assign(new Event("navigate", { cancelable: true }), {
          navigationType,
          destination: { url: new URL(url, window.location.href).href, key: "previous" },
        }),
      );

    it("asks first, then goes to the page Back was going to", async () => {
      const { user } = setup();
      expect(goBack()).toBe(true);
      await user.type(screen.getByLabelText("Title"), "!");
      expect(goBack()).toBe(false);
      await user.click(await screen.findByRole("button", { name: "Stay" }));
      expect(navigation.traverseTo).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Title")).toHaveValue("The Silent Signal!");

      expect(goBack()).toBe(false);
      await user.click(await screen.findByRole("button", { name: "Leave" }));
      expect(navigation.traverseTo).toHaveBeenCalledExactlyOnceWith("previous");
    });

    it("leaves other navigation, and Back within the page, alone", async () => {
      const { user } = setup();
      await user.type(screen.getByLabelText("Title"), "!");
      expect(goBack("/admin/other", "push")).toBe(true);
      expect(goBack(`${window.location.pathname}?x=1`)).toBe(true);
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("link guard", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Title"), "!");
    expect(fireEvent(window, new Event("beforeunload", { cancelable: true }))).toBe(false);

    await user.click(screen.getByRole("link", { name: "Books" }));
    const dialog = await screen.findByRole("dialog", { name: "Leave without saving?" });
    expect(dialog).toHaveTextContent("Your changes to this book will be lost.");
    await user.click(within(dialog).getByRole("button", { name: "Stay" }));
    expect(h.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Title")).toHaveValue("The Silent Signal!");
    await waitFor(() => expect(screen.getByRole("link", { name: "Books" })).toHaveFocus());

    await user.click(screen.getByRole("link", { name: "Books" }));
    await user.click(await screen.findByRole("button", { name: "Leave" }));
    expect(h.push).toHaveBeenCalledExactlyOnceWith("/admin/books");
  });

  it("does not ask when nothing changed, or for a new tab", async () => {
    const { user } = setup();
    const link = screen.getByRole("link", { name: "Books" });
    link.addEventListener("click", (e) => e.preventDefault()); // jsdom cannot navigate
    expect(fireEvent(window, new Event("beforeunload", { cancelable: true }))).toBe(true);
    await user.click(link);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.type(screen.getByLabelText("Title"), "!");
    fireEvent.click(link, { ctrlKey: true });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
