import { act, screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LibraryView } from "@/features/library/components/library-view";
import { renderAdmin } from "@/test/admin";
import { API, fail, ok } from "@/test/msw/envelope";
import { SignedInOnly } from "./components/signed-in-only";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/library" }));

const view = (
  <SignedInOnly>
    <LibraryView />
  </SignedInOnly>
);

describe("/library when the session ends", () => {
  beforeEach(() => vi.clearAllMocks());

  it("a plain 401 hides the library and asks the server page again, which redirects", async () => {
    renderAdmin(view, {
      handlers: [
        http.get(`${API}/library`, () => fail(401, "Unauthorized")),
        http.get(`${API}/me`, () => fail(401, "Unauthorized")),
      ],
    });
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("heading", { name: "Your library" })).not.toBeInTheDocument();
  });

  it("stays for a signed-in user", async () => {
    renderAdmin(view, { handlers: [http.get(`${API}/library`, () => ok({ items: [], nextCursor: null }))] });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.getByRole("heading", { name: "Your library" })).toBeInTheDocument();
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
