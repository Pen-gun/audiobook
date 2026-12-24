import type { AdminRole } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { qk } from "@/lib/query-keys";
import { API, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useAdminRoles } from "./use-admin-roles";

const role: AdminRole = {
  id: "r1",
  key: "listener",
  name: "Listener",
  isSystem: true,
  permissionKeys: [],
  userCount: 3,
};

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

describe("useAdminRoles", () => {
  it("returns the roles array under qk.admin.roles", async () => {
    server.use(http.get(`${API}/admin/roles`, () => ok({ roles: [role] })));
    const { qc, wrapper } = setup();
    const { result } = renderHook(() => useAdminRoles(true), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([role]));
    expect(qc.getQueryData(qk.admin.roles)).toEqual([role]);
  });

  it("does not fetch while disabled", async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/admin/roles`, () => {
        calls += 1;
        return ok({ roles: [role] });
      }),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useAdminRoles(false), { wrapper });
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
    expect(result.current.fetchStatus).toBe("idle");
  });
});
