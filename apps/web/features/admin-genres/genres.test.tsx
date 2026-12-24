import type { Genre } from "@audiobook/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, type RequestHandler } from "msw";
import { toast, Toaster } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderAdmin } from "@/test/admin";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { GenresView } from "./components/genres-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/admin/genres" }));

const fiction: Genre = { id: "g1", name: "Fiction", slug: "fiction", bookCount: 12 };
const poetry: Genre = { id: "g2", name: "poetry", slug: "poetry", bookCount: 0 };
const science: Genre = { id: "g3", name: "Science Fiction", slug: "science-fiction", bookCount: 1 };
const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");

/** The genres page on a small in-memory API. `handlers` answer instead of it from the first request on. */
function setup({ genres = [fiction, poetry, science], handlers = [] }: { genres?: Genre[]; handlers?: RequestHandler[] } = {}) {
  const db = { genres };
  const sent: { method: string; id?: string; body?: unknown }[] = [];
  server.use(
    http.get(`${API}/genres`, ({ request }) => {
      expect(new URL(request.url).search).toBe("?all=1");
      return ok({ genres: db.genres });
    }),
    http.post(`${API}/genres`, async ({ request }) => {
      const body = (await request.json()) as { name: string };
      sent.push({ method: "POST", body });
      const genre: Genre = { id: "new", name: body.name, slug: slug(body.name), bookCount: 0 };
      db.genres = [...db.genres, genre];
      return ok({ genre }, 201);
    }),
    http.patch(`${API}/genres/:id`, async ({ request, params }) => {
      const body = (await request.json()) as { name: string };
      sent.push({ method: "PATCH", id: String(params.id), body });
      db.genres = db.genres.map((g) => (g.id === params.id ? { ...g, name: body.name, slug: slug(body.name) } : g));
      const { id, name, slug: newSlug } = db.genres.find((g) => g.id === params.id)!;
      return ok({ genre: { id, name, slug: newSlug } }); // the API leaves bookCount out of this answer
    }),
    http.delete(`${API}/genres/:id`, ({ params }) => {
      sent.push({ method: "DELETE", id: String(params.id) });
      db.genres = db.genres.filter((g) => g.id !== params.id);
      return new Response(null, { status: 204 });
    }),
  );
  server.use(...handlers);
  const view = renderAdmin(
    <>
      <h1>Genres</h1>
      <GenresView />
      <Toaster />
    </>,
  );
  return { db, sent, ...view };
}

const names = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0]!.textContent);
const row = (name: string) => screen.getByRole("button", { name: `Options for ${name}` }).closest("tr")!;
const newName = () => screen.getByRole("textbox", { name: "New genre name" });
const add = () => screen.getByRole("button", { name: "Add genre" });

async function choose(genre: string, action: "Rename" | "Delete genre") {
  await userEvent.click(await screen.findByRole("button", { name: `Options for ${genre}` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: action }));
}
async function startRename(genre: string) {
  await choose(genre, "Rename");
  return screen.findByRole("textbox", { name: "Genre name" });
}

afterEach(() => toast.dismiss());

describe("genres table", () => {
  it("shows the name, the Browse link and the number of published books", async () => {
    setup();
    await screen.findByRole("button", { name: "Options for Fiction" });
    expect(names()).toEqual(["Fiction", "poetry", "Science Fiction"]);
    const link = within(row("Fiction")).getByRole("link");
    expect(link).toHaveAttribute("href", "/browse?genre=fiction");
    expect(link).toHaveAttribute("target", "_blank");
    expect(within(row("Fiction")).getByRole("cell", { name: /^12/ })).toBeInTheDocument();
  });

  it("truncates a long link and keeps the whole of it in the title", async () => {
    const long = "a".repeat(60);
    setup({ genres: [{ ...fiction, slug: long }] });
    const link = await screen.findByRole("link");
    expect(link).toHaveAttribute("title", `/browse?genre=${long}`);
    expect(link).toHaveClass("truncate");
  });

  it("says when there are none", async () => {
    setup({ genres: [] });
    expect(await screen.findByText("No genres yet")).toBeInTheDocument();
    expect(screen.getByText("Add one above to start grouping books.")).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    setup({ handlers: [http.get(`${API}/genres`, () => fail(400, "Bad"), { once: true })] });
    expect(await screen.findByText("We couldn't load genres.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Options for Fiction" })).toBeInTheDocument();
  });
});

describe("adding a genre", () => {
  it("adds it once, in name order, and refreshes everything that lists genres", async () => {
    const { sent, qc } = setup();
    await screen.findByRole("button", { name: "Options for Fiction" });
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    await userEvent.type(newName(), " Mystery ");
    fireEvent.click(add());
    fireEvent.click(add());
    expect(await screen.findByText("Genre added.")).toBeInTheDocument();
    expect(sent).toEqual([{ method: "POST", body: { name: "Mystery" } }]);
    await waitFor(() => expect(names()).toEqual(["Fiction", "Mystery", "poetry", "Science Fiction"]));
    expect(newName()).toHaveValue("");
    for (const queryKey of [["genres"], ["home"], ["books"]]) expect(invalidate).toHaveBeenCalledWith({ queryKey });
  });

  it("checks the name before sending", async () => {
    const { sent } = setup();
    await userEvent.click(add());
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    await userEvent.type(newName(), "x".repeat(61));
    expect(await screen.findByText("Use 60 characters or fewer.")).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it.each([
    ["GENRE_EXISTS", () => fail(409, "Genre already exists", "GENRE_EXISTS"), "A genre with this name already exists."],
    ["a name of symbols only", () => fail(400, "Invalid genre name"), "Use at least one letter or number."],
  ])("%s shows under the field, and the text stays", async (_name, answer, message) => {
    setup({ handlers: [http.post(`${API}/genres`, answer)] });
    await userEvent.type(newName(), "!!!{Enter}");
    await waitFor(() => expect(newName()).toHaveAccessibleDescription(message));
    expect(newName()).toHaveValue("!!!");
    expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(0);
  });

  it("toasts any other failure once and keeps the text", async () => {
    setup({ handlers: [http.post(`${API}/genres`, () => fail(500, "Boom"))] });
    await userEvent.type(newName(), "Mystery{Enter}");
    expect(await screen.findAllByText("Boom")).toHaveLength(1);
    expect(newName()).toHaveValue("Mystery");
  });
});

describe("renaming a genre", () => {
  const warning = "Renaming changes the Browse link. Old links to this genre will stop working.";

  it("renames, re-sorts and keeps the book count", async () => {
    const { sent } = setup();
    const input = await startRename("Fiction");
    expect(input).toHaveFocus();
    expect(screen.getByText(warning)).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, "Stories{Enter}");
    expect(await screen.findByText("Genre renamed.")).toBeInTheDocument();
    expect(sent).toEqual([{ method: "PATCH", id: "g1", body: { name: "Stories" } }]);
    await waitFor(() => expect(names()).toEqual(["poetry", "Science Fiction", "Stories"]));
    expect(within(row("Stories")).getByRole("cell", { name: /^12/ })).toBeInTheDocument();
    expect(within(row("Stories")).getByRole("link")).toHaveAttribute("href", "/browse?genre=stories");
  });

  it("warns only when published books use it, and Esc cancels", async () => {
    const { sent } = setup();
    const input = await startRename("poetry");
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    await userEvent.type(input, "x{Escape}");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Genre name" })).not.toBeInTheDocument());
    expect(sent).toEqual([]);
    expect(screen.getByRole("button", { name: "Options for poetry" })).toHaveFocus();
  });

  it("a case-only rename that the API accepts shows the new name", async () => {
    const { sent } = setup();
    const input = await startRename("poetry");
    await userEvent.clear(input);
    await userEvent.type(input, "Poetry{Enter}");
    await waitFor(() => expect(names()).toContain("Poetry"));
    expect(sent).toHaveLength(1);
  });

  it("a case-only rename that the API refuses stays open with the error", async () => {
    setup({ handlers: [http.patch(`${API}/genres/:id`, () => fail(409, "Genre already exists", "GENRE_EXISTS"))] });
    const input = await startRename("poetry");
    await userEvent.clear(input);
    await userEvent.type(input, "Poetry{Enter}");
    expect(await screen.findByText("A genre with this name already exists.")).toBeInTheDocument();
    expect(input).toHaveValue("Poetry");
    expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(0);
  });

  it("GENRE_NOT_FOUND: says so, closes and refetches", async () => {
    const { db } = setup({ handlers: [http.patch(`${API}/genres/:id`, () => fail(404, "Genre not found", "GENRE_NOT_FOUND"))] });
    const input = await startRename("Fiction");
    db.genres = [poetry];
    await userEvent.type(input, "s{Enter}");
    expect(await screen.findByText("This genre was deleted elsewhere.")).toBeInTheDocument();
    await waitFor(() => expect(names()).toEqual(["poetry"]));
  });

  it("adding while a rename is open keeps both inputs apart", async () => {
    setup();
    const input = await startRename("Fiction");
    await userEvent.type(input, " and more");
    await userEvent.type(newName(), "Mystery");
    expect(input).toHaveValue("Fiction and more");
    await userEvent.click(add());
    await screen.findByText("Genre added.");
    expect(newName()).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Genre name" })).toHaveValue("Fiction and more");
  });
});

describe("deleting a genre", () => {
  it.each([
    ["Fiction", "It will be removed from 12 published books (and any drafts). The books stay."],
    ["Science Fiction", "It will be removed from 1 published book (and any drafts). The books stay."],
    ["poetry", "No published books use it."],
  ])("%s: says what it affects", async (name, body) => {
    setup();
    await choose(name, "Delete genre");
    const dialog = await screen.findByRole("dialog", { name: `Delete ${name}?` });
    expect(dialog).toHaveTextContent(body);
  });

  it("deletes after confirming", async () => {
    const { sent } = setup();
    await choose("Fiction", "Delete genre");
    expect(sent).toEqual([]);
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete genre" }));
    expect(await screen.findByText("Genre deleted.")).toBeInTheDocument();
    expect(sent).toEqual([{ method: "DELETE", id: "g1" }]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(names()).toEqual(["poetry", "Science Fiction"]);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
  });

  it("GENRE_NOT_FOUND closes the dialog and refetches", async () => {
    const { db } = setup({ handlers: [http.delete(`${API}/genres/:id`, () => fail(404, "Genre not found", "GENRE_NOT_FOUND"))] });
    await choose("Fiction", "Delete genre");
    db.genres = [poetry];
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete genre" }));
    expect(await screen.findAllByText("This genre was deleted elsewhere.")).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(names()).toEqual(["poetry"]));
  });

  it("a server error keeps the genre and stays in the dialog", async () => {
    setup({ handlers: [http.delete(`${API}/genres/:id`, () => fail(500, "Boom"))] });
    await choose("Fiction", "Delete genre");
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete genre" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Boom");
    expect(screen.getAllByText("Boom")).toHaveLength(1);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(names()).toContain("Fiction");
  });
});
