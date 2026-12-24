import { useQuery } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { renderAdmin } from "@/test/admin";
import { beginSessionEnd } from "@/lib/session-end";
import { API, fail } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { SectionGate } from "./section-gate";

const { replace, refresh, router } = vi.hoisted(() => {
  const replace = vi.fn();
  const refresh = vi.fn();
  return { replace, refresh, router: { replace, refresh } };
});
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/admin/roles" }));

const both = { isSuperAdmin: false, permissions: ["user:read" as const, "role:manage" as const] };

describe("SectionGate", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the section to someone who may open it", () => {
    renderAdmin(<SectionGate section="roles">content</SectionGate>, { permissions: both });
    expect(screen.getByText("content")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("goes to the first section still allowed when access is lost", async () => {
    const { qc } = renderAdmin(<SectionGate section="roles">content</SectionGate>, { permissions: both });
    act(() => void qc.setQueryData(qk.permissions, { isSuperAdmin: false, permissions: ["user:read"] }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/users"));
    expect(screen.queryByText("content")).not.toBeInTheDocument();
  });

  it("goes home when no section is left", async () => {
    const { qc } = renderAdmin(<SectionGate section="roles">content</SectionGate>, { permissions: both });
    act(() => void qc.setQueryData(qk.permissions, { isSuperAdmin: false, permissions: [] }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });

  it("stays when the permissions could not be read", async () => {
    const { qc } = renderAdmin(<SectionGate section="roles">content</SectionGate>, { permissions: both });
    server.use(http.get(`${API}/me/permissions`, () => fail(500, "Boom")));
    await act(() => qc.resetQueries({ queryKey: qk.permissions }));
    await waitFor(() => expect(qc.getQueryState(qk.permissions)?.status).toBe("error"));
    expect(screen.getByText("content")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("checks the permissions again when the API answers FORBIDDEN, and leaves", async () => {
    function Roles() {
      useQuery({ queryKey: ["x"], queryFn: () => unwrap(client.api.admin.roles.$get()) });
      return null;
    }
    server.use(http.get(`${API}/admin/roles`, () => fail(403, "Forbidden", "FORBIDDEN")));
    const view = renderAdmin(
      <SectionGate section="roles">
        <Roles />
      </SectionGate>,
      { permissions: both },
    );
    view.access.permissions = { isSuperAdmin: false, permissions: ["user:read"] };
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/users"));
  });

  it("a plain 401 (a ban or an ended session) forgets the user and asks the server page again", async () => {
    function Users() {
      const users = useQuery({
        queryKey: ["admin", "users", null],
        queryFn: () => unwrap(client.api.admin.users.$get({ query: {} })),
      });
      return <p>{users.data ? "names" : ""}</p>;
    }
    const { qc } = renderAdmin(
      <SectionGate section="users">
        <Users />
      </SectionGate>,
      {
        handlers: [
          http.get(`${API}/admin/users`, () => fail(401, "Unauthorized")),
          http.get(`${API}/me`, () => fail(401, "Unauthorized")),
        ],
        seed: (qc) => {
          qc.setQueryData(["admin", "users", null], { items: [], nextCursor: null });
          qc.setQueryData(["admin", "roles"], ["left over"]);
        },
      },
    );
    expect(screen.getByText("names")).toBeInTheDocument();
    await act(() => qc.invalidateQueries({ queryKey: ["admin", "users"] }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("names")).not.toBeInTheDocument();
    expect(qc.getQueryData(["admin", "roles"])).toBeUndefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it("leaves a sign-out that is under way alone", async () => {
    const undo = beginSessionEnd();
    const { qc } = renderAdmin(<SectionGate section="roles">content</SectionGate>);
    act(() => void qc.setQueryData(qk.me, null));
    await waitFor(() => expect(screen.queryByText("content")).not.toBeInTheDocument());
    expect(refresh).not.toHaveBeenCalled();
    undo();
  });
});
