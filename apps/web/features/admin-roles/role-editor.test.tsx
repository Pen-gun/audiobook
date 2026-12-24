import { PERMISSION_DESCRIPTIONS, type AdminRole, type PermissionKey } from "@audiobook/shared";
import { MutationObserver } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { adminMe } from "@/test/admin";
import { API, fail, ok } from "@/test/msw/envelope";
import { item, listener, moderator, setup, type Options } from "./roles-test-setup";

const h = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: h.replace }), usePathname: () => "/admin/roles" }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => toast.dismiss());

const editor = (name: string) => screen.findByRole("region", { name });
const nameField = () => screen.getByRole("textbox", { name: "Name" });
const box = (key: PermissionKey) => screen.getByRole("checkbox", { name: PERMISSION_DESCRIPTIONS[key] });
const button = (name: string) => screen.getByRole("button", { name });
const ready = () => screen.findByRole("group", { name: "BOOKS" });

describe("role editor", () => {
  it("shows the permissions in groups with their keys and descriptions", async () => {
    setup({ url: "?role=r2" });
    await editor("Moderator");
    const books = await ready();
    expect(within(books).getByText("book:publish")).toBeInTheDocument();
    expect(box("book:publish")).toBeChecked();
    expect(box("book:create")).not.toBeChecked();
    expect(within(screen.getByRole("group", { name: "PEOPLE" })).getByText("role:manage")).toBeInTheDocument();
    expect(button("Save changes")).toBeDisabled();
  });

  it("system role: no rename, no delete, and a save sends only the permissions", async () => {
    const { sent } = setup({ url: "?role=r1" });
    await editor("Listener");
    await ready();
    await userEvent.click(box("user:read"));
    expect(nameField()).toBeDisabled();
    expect(nameField()).toHaveValue("Listener");
    expect(screen.getByText("Built-in roles can't be renamed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete role" })).not.toBeInTheDocument();
    await userEvent.click(button("Save changes"));
    await screen.findByText("Role saved.");
    expect(sent).toEqual([{ method: "PATCH", id: "r1", body: { permissionKeys: ["user:read"] } }]);
  });

  it("saves a custom role, shows the answer and rereads the caller's own permissions", async () => {
    const { sent, qc, calls } = setup({ url: "?role=r2" });
    await ready();
    const before = calls.permissions;
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), "  Helpers ");
    await userEvent.click(box("user:ban"));
    await userEvent.click(box("book:publish"));
    await userEvent.click(button("Save changes"));
    expect(await screen.findByText("Role saved.")).toBeInTheDocument();
    expect(sent).toEqual([
      { method: "PATCH", id: "r2", body: { name: "Helpers", permissionKeys: ["review:delete:any", "user:ban", "user:read"] } },
    ]);
    expect(await editor("Helpers")).toBeInTheDocument();
    expect(nameField()).toHaveValue("Helpers");
    await waitFor(() => expect(button("Save changes")).toBeDisabled());
    await waitFor(() => expect(calls.permissions).toBeGreaterThan(before));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "users"] });
  });

  it("leaves the page when saving took away the caller's own role:manage", async () => {
    const { access } = setup({
      url: "?role=r2",
      roles: [{ ...moderator, permissionKeys: ["role:manage", "user:read"] }],
      permissions: { isSuperAdmin: false, permissions: ["role:manage", "user:read"] },
    });
    await ready();
    await userEvent.click(box("role:manage"));
    access.permissions = { isSuperAdmin: false, permissions: ["user:read"] };
    await userEvent.click(button("Save changes"));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/admin/users"));
    expect(screen.queryByText("We couldn't load roles.")).not.toBeInTheDocument();
  });

  it("warns about role:manage while it is checked", async () => {
    setup({ url: "?role=r2" });
    await ready();
    const warning = "People with this permission can give others any permission they have themselves.";
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    await userEvent.click(box("role:manage"));
    expect(screen.getByText(warning)).toBeInTheDocument();
    expect(box("role:manage")).toHaveAccessibleDescription(warning);
  });

  it("role:manage cannot be given to the built-in role, only taken away", async () => {
    const { unmount } = setup({ url: "?role=r1" });
    await ready();
    expect(box("role:manage")).toBeDisabled();
    expect(box("user:read")).toBeEnabled();
    unmount();

    setup({ url: "?role=r1", roles: [{ ...listener, permissionKeys: ["role:manage"] }] });
    await ready();
    expect(box("role:manage")).toHaveAccessibleDescription(
      "People with this permission can give others any permission they have themselves. Every new account gets this role, so that is everyone who signs up.",
    );
    await userEvent.click(box("role:manage"));
    expect(box("role:manage")).not.toBeChecked();
    expect(box("role:manage")).toBeEnabled();
  });

  it("offers only permissions the caller has, and keeps the role's others", async () => {
    setup({ url: "?role=r2", permissions: { isSuperAdmin: false, permissions: ["role:manage", "user:ban"] } });
    await ready();
    expect(await screen.findByText("You can only give permissions you have yourself.")).toBeInTheDocument();
    expect(box("user:ban")).toBeEnabled();
    expect(box("genre:manage")).toBeDisabled();
    await userEvent.click(box("book:publish")); // the role's, not the caller's
    expect(box("book:publish")).not.toBeChecked();
    expect(box("book:publish")).toBeEnabled();
  });

  it("lists a permission that no longer exists under OTHER, says what to do, and can drop it", async () => {
    const { sent } = setup({
      url: "?role=r2",
      roles: [{ ...moderator, permissionKeys: ["book:old" as PermissionKey, "user:read"] }],
    });
    const gone = within(await screen.findByRole("group", { name: "OTHER" })).getByRole("checkbox");
    expect(gone).toHaveAccessibleDescription("This permission no longer exists. Untick it to save.");
    await userEvent.click(gone);
    expect(gone).not.toHaveAccessibleDescription();
    await userEvent.click(button("Save changes"));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toEqual({ permissionKeys: ["user:read"] });
  });

  it("a refusal by the API's validator shows plain words, not its raw text", async () => {
    setup({
      url: "?role=r2",
      handlers: [http.patch(`${API}/admin/roles/:id`, () => fail(400, '[{"code":"invalid_value"}]'))],
    });
    await ready();
    await userEvent.click(box("user:ban"));
    await userEvent.click(button("Save changes"));
    expect(await screen.findByText("That couldn't be saved. Check your changes and try again.")).toBeInTheDocument();
    expect(screen.queryByText(/invalid_value/)).not.toBeInTheDocument();
  });

  it("does not give back a permission that was removed elsewhere since the page loaded", async () => {
    const { db, sent } = setup({ url: "?role=r2" });
    await ready();
    await userEvent.click(box("genre:manage"));
    db.roles = [{ ...moderator, permissionKeys: ["user:read"] }];
    await userEvent.click(button("Save changes"));
    await screen.findByText("Role saved.");
    expect(sent).toEqual([{ method: "PATCH", id: "r2", body: { permissionKeys: ["genre:manage", "user:read"] } }]);
    expect(box("book:publish")).not.toBeChecked();
  });

  it("asks before you take role:manage away from yourself", async () => {
    const own = { ...moderator, permissionKeys: ["role:manage", "user:read"] as PermissionKey[] };
    const { sent } = setup({
      url: "?role=r2",
      roles: [listener, own],
      me: { ...adminMe, roles: [{ key: "moderator", name: "Moderator" }] },
    });
    await ready();
    await userEvent.click(box("role:manage"));
    await userEvent.click(button("Save changes"));
    const dialog = await screen.findByRole("dialog", { name: "Remove your own access to roles?" });
    expect(sent).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await screen.findByText("Role saved.");
    expect(sent).toEqual([{ method: "PATCH", id: "r2", body: { permissionKeys: ["user:read"] } }]);
  });

  it("does not ask when another of your roles still gives role:manage", async () => {
    const { sent } = setup({
      url: "?role=r2",
      roles: [
        { ...moderator, permissionKeys: ["role:manage"] },
        { ...listener, id: "r5", key: "boss", permissionKeys: ["role:manage"] },
      ],
      me: { ...adminMe, roles: [{ key: "moderator", name: "Moderator" }, { key: "boss", name: "Boss" }] },
    });
    await ready();
    await userEvent.click(box("role:manage"));
    await userEvent.click(button("Save changes"));
    await waitFor(() => expect(sent).toHaveLength(1));
  });

  it("keeps a permission the catalogue does not know, and sends it back", async () => {
    const odd = "audit:read" as PermissionKey;
    const { sent } = setup({ url: "?role=r2", roles: [{ ...moderator, permissionKeys: [odd, "user:read"] }] });
    const other = await screen.findByRole("group", { name: "OTHER" });
    expect(within(other).getByRole("checkbox")).toBeChecked();
    await userEvent.click(box("user:ban"));
    await userEvent.click(button("Save changes"));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body?.permissionKeys).toEqual([odd, "user:ban", "user:read"]);
  });

  it("checks the name before sending anything", async () => {
    const { sent } = setup({ url: "?role=r2" });
    await ready();
    await userEvent.clear(nameField());
    await userEvent.click(button("Save changes"));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    await userEvent.type(nameField(), "x".repeat(51));
    expect(await screen.findByText("Use 50 characters or fewer.")).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it("enter submits once and toggles nothing", async () => {
    const { sent } = setup({ url: "?role=r2" });
    await ready();
    await userEvent.type(nameField(), "s{Enter}{Enter}");
    await screen.findByText("Role saved.");
    expect(sent).toEqual([
      { method: "PATCH", id: "r2", body: { name: "Moderators" } },
    ]);
  });

  it("follows the server while untouched, and keeps unsaved changes over the latest version", async () => {
    const { db, qc } = setup({ url: "?role=r2" });
    await ready();
    const refetch = () => act(() => qc.invalidateQueries({ queryKey: qk.admin.roles }));
    db.roles = [{ ...moderator, permissionKeys: ["user:read"] }];
    await refetch();
    await waitFor(() => expect(box("book:publish")).not.toBeChecked());
    await userEvent.click(box("genre:manage"));
    db.roles = [{ ...moderator, permissionKeys: [], userCount: 9 }];
    await refetch();
    await waitFor(async () => expect(await item("Moderator")).toHaveTextContent("9 people"));
    expect(box("genre:manage")).toBeChecked();
    expect(box("user:read")).not.toBeChecked();
  });

  it("ROLE_EXISTS shows under the name and keeps the edits", async () => {
    setup({
      url: "?role=r2",
      handlers: [
        http.patch(`${API}/admin/roles/:id`, () => fail(409, "A role with this name already exists", "ROLE_EXISTS")),
      ],
    });
    await ready();
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), "Author");
    await userEvent.click(button("Save changes"));
    await waitFor(() => expect(nameField()).toHaveAccessibleDescription("A role with this name already exists."));
    expect(nameField()).toHaveValue("Author");
    expect(nameField()).toHaveFocus();
    // Not toasted as well.
    expect(screen.getAllByText(/A role with this name already exists/)).toHaveLength(1);
  });

  it("ROLE_NOT_FOUND: says so, refetches and clears the selection", async () => {
    const { db, updates } = setup({
      url: "?role=r2",
      handlers: [http.patch(`${API}/admin/roles/:id`, () => fail(404, "Role not found", "ROLE_NOT_FOUND"))],
    });
    await ready();
    await userEvent.click(box("genre:manage"));
    db.roles = [listener];
    await userEvent.click(button("Save changes"));
    expect(await screen.findAllByText("This role was deleted elsewhere.")).toHaveLength(1);
    expect(await screen.findByText("Select a role to see what it can do.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Moderator/ })).not.toBeInTheDocument());
    expect(updates.at(-1)?.searchParams.has("role")).toBe(false);
  });

  it("says so when a refetch shows that the role being edited is gone", async () => {
    const { db, qc } = setup({ url: "?role=r2" });
    await ready();
    await userEvent.click(box("genre:manage"));
    db.roles = [listener];
    await act(() => qc.invalidateQueries({ queryKey: qk.admin.roles }));
    expect(await screen.findByText("This role was deleted elsewhere.")).toBeInTheDocument();
    expect(screen.getByText("Select a role to see what it can do.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("a refused save changes nothing and keeps the edits", async () => {
    const { qc } = setup({
      url: "?role=r2",
      handlers: [http.patch(`${API}/admin/roles/:id`, () => fail(500, "Boom"))],
    });
    await ready();
    await userEvent.click(box("genre:manage"));
    await userEvent.click(button("Save changes"));
    expect(await screen.findAllByText("Boom")).toHaveLength(1);
    expect(box("genre:manage")).toBeChecked();
    expect(button("Save changes")).toBeEnabled();
    expect(qc.getQueryData<AdminRole[]>(qk.admin.roles)?.find((r) => r.id === "r2")).toEqual(moderator);
  });

  it("offers a retry when the permission list fails to load", async () => {
    setup({
      url: "?role=r2",
      handlers: [http.get(`${API}/admin/permissions`, () => fail(400, "Bad"), { once: true })],
    });
    expect(await screen.findByText("We couldn't load the permissions.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    await userEvent.click(button("Try again"));
    expect(await ready()).toBeInTheDocument();
  });
});

describe("new role", () => {
  it("creates the role once and selects it", async () => {
    const { sent, updates } = setup();
    await item("Moderator");
    await userEvent.click(button("New role"));
    await editor("New role");
    await ready();
    expect(screen.queryByRole("button", { name: "Delete role" })).not.toBeInTheDocument();
    await userEvent.type(nameField(), " Narrator team ");
    await userEvent.click(box("book:update:any"));
    const create = button("Create role");
    fireEvent.click(create);
    fireEvent.click(create);
    expect(await screen.findByText("Role created.")).toBeInTheDocument();
    expect(sent).toEqual([{ method: "POST", body: { name: "Narrator team", permissionKeys: ["book:update:any"] } }]);
    expect(updates.at(-1)?.searchParams.get("role")).toBe("new-id");
    expect(await editor("Narrator team")).toBeInTheDocument();
    expect(await item("Narrator team")).toHaveAttribute("aria-current", "true");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks for a name", async () => {
    const { sent } = setup();
    await item("Moderator");
    await userEvent.click(button("New role"));
    await userEvent.click(await screen.findByRole("button", { name: "Create role" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(sent).toEqual([]);
  });
});

describe("deleting a role", () => {
  const open = async (options: Options) => {
    const view = setup(options);
    await userEvent.click(await screen.findByRole("button", { name: "Delete role" }));
    return { ...view, dialog: await screen.findByRole("dialog") };
  };

  it("says how many people lose it, deletes, and clears the selection", async () => {
    const { dialog, sent, updates, calls } = await open({ url: "?role=r2" });
    expect(dialog).toHaveAccessibleName("Delete the Moderator role?");
    expect(dialog).toHaveTextContent("2 people will lose the permissions it gives. This can't be undone.");
    const before = calls.permissions;
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete role" }));
    expect(await screen.findByText("Role deleted.")).toBeInTheDocument();
    expect(sent).toEqual([{ method: "DELETE", id: "r2" }]);
    expect(updates.at(-1)?.searchParams.has("role")).toBe(false);
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Moderator/ })).not.toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("This role was deleted elsewhere.")).not.toBeInTheDocument();
    await waitFor(() => expect(calls.permissions).toBeGreaterThan(before));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
  });

  it("uses the singular for one person", async () => {
    const { dialog } = await open({ url: "?role=r3" });
    expect(dialog).toHaveTextContent("1 person will lose the permissions it gives. This can't be undone.");
  });

  it("says when no one has it, with the count read again as the dialog opens", async () => {
    const view = setup({ url: "?role=r2" });
    const del = await screen.findByRole("button", { name: "Delete role" });
    view.db.roles = [{ ...moderator, userCount: 0 }];
    await userEvent.click(del);
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("No one has this role."));
  });

  it("a role with unsaved edits deletes without asking to discard them", async () => {
    setup({ url: "?role=r2" });
    await ready();
    await userEvent.click(box("genre:manage"));
    await userEvent.click(button("Delete role"));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete role" }));
    await screen.findByText("Role deleted.");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByText("This role was deleted elsewhere.")).not.toBeInTheDocument();
  });

  it("SYSTEM_ROLE: toasts the API's message and keeps the role", async () => {
    const { dialog } = await open({
      url: "?role=r2",
      handlers: [
        http.delete(`${API}/admin/roles/:id`, () => fail(409, "System roles cannot be deleted", "SYSTEM_ROLE")),
      ],
    });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete role" }));
    expect(await screen.findAllByText("System roles cannot be deleted")).toHaveLength(1);
    expect(await editor("Moderator")).toBeInTheDocument();
  });

  it("a server error stays in the dialog", async () => {
    const { dialog } = await open({
      url: "?role=r2",
      handlers: [http.delete(`${API}/admin/roles/:id`, () => fail(500, "Boom"))],
    });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete role" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Boom");
    expect(screen.getAllByText("Boom")).toHaveLength(1);
  });
});

describe("switching with unsaved changes", () => {
  const dirty = async () => {
    const view = setup({ url: "?role=r2" });
    await ready();
    await userEvent.click(box("genre:manage"));
    return view;
  };

  it("keeps editing on request", async () => {
    const { updates } = await dirty();
    await userEvent.click(await item("Author"));
    const dialog = await screen.findByRole("dialog", { name: "Discard changes to Moderator?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await editor("Moderator")).toBeInTheDocument();
    expect(box("genre:manage")).toBeChecked();
    expect(updates).toEqual([]); // so Back does not find the same role twice
    expect(await item("Author")).toHaveFocus();
  });

  it("discards and switches", async () => {
    await dirty();
    await userEvent.click(await item("Author"));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await editor("Author")).toBeInTheDocument();
    expect(box("genre:manage")).not.toBeChecked();
    await userEvent.click(await item("Moderator"));
    await editor("Moderator");
    expect(box("genre:manage")).not.toBeChecked();
  });

  it("asks before New role too", async () => {
    await dirty();
    await userEvent.click(button("New role"));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard" }));
    expect(await editor("New role")).toBeInTheDocument();
    expect(nameField()).toHaveValue("");
  });

  it("cannot discard changes that are being saved, and then goes where was asked", async () => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const { updates } = setup({
      handlers: [
        http.post(`${API}/admin/roles`, async () => {
          await answered;
          return ok({ role: { ...moderator, id: "late", name: "Late" } }, 201);
        }),
      ],
    });
    await item("Moderator");
    await userEvent.click(button("New role"));
    await ready();
    await userEvent.type(nameField(), "Late");
    await userEvent.click(button("Create role"));
    await userEvent.click(await item("Author"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Discard" })).toBeDisabled();
    answer();
    expect(await screen.findByText("Role created.")).toBeInTheDocument();
    expect(await editor("Author")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(updates.at(-1)?.searchParams.get("role")).toBe("r3");
  });

  it("a request still running for another role does not swallow a save", async () => {
    const { qc, sent } = setup({ url: "?role=r2" });
    await ready();
    // As left behind by an earlier visit to the page.
    void new MutationObserver(qc, {
      mutationKey: ["admin", "roles", "write", "r3"],
      mutationFn: () => new Promise(() => {}),
    }).mutate();
    await userEvent.click(box("genre:manage"));
    await userEvent.click(button("Save changes"));
    await screen.findByText("Role saved.");
    expect(sent).toHaveLength(1);
  });

  it("goes straight back to the list with nothing changed", async () => {
    setup({ url: "?role=r2" });
    await editor("Moderator");
    await userEvent.click(button("Roles"));
    expect(await screen.findByText("Select a role to see what it can do.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("focus on a phone, where the list and the editor take turns", () => {
  beforeEach(() => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: false, media: query }) as MediaQueryList);
  });
  afterEach(() => vi.restoreAllMocks());

  it("goes to the editor's heading on open, and back to the role in the list", async () => {
    setup();
    await userEvent.click(await item("Moderator"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Moderator" })).toHaveFocus());
    await userEvent.click(button("Roles"));
    await waitFor(async () => expect(await item("Moderator")).toHaveFocus());
  });

  it("does not take the focus when the page opens on a role", async () => {
    setup({ url: "?role=r2" });
    await ready();
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(document.body).toHaveFocus();
  });
});
