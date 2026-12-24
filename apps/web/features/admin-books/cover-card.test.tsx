import type { AdminBook } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { FakeXhr, fileOf } from "@/test/fake-xhr";
import { adminBookFixture } from "@/test/fixtures/admin-book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: h.toast }));

import { useAdminBook } from "./api/use-admin-book";
import { CoverCard } from "./components/cover-card";

let calls: string[];
let patches: unknown[];

function setup(over: Partial<AdminBook> = {}, canEdit = true) {
  let book = { ...adminBookFixture, ...over };
  server.use(
    http.get(`${API}/admin/books/b1`, () => ok({ book })),
    http.post(`${API}/admin/uploads/presign`, () => {
      calls.push("presign");
      const n = calls.filter((c) => c === "presign").length;
      return ok({ key: `covers/b1/${n}.png`, uploadUrl: `https://s3.test/${n}`, expiresAt: "2026-12-24T00:00:00Z" });
    }),
    http.patch(`${API}/admin/books/b1`, async ({ request }) => {
      calls.push("patch");
      const body = (await request.json()) as { coverKey: string | null };
      patches.push(body);
      if (body.coverKey === null) book = { ...book, coverKey: null, coverUrl: null };
      return ok({ book });
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Live() {
    const { data } = useAdminBook("b1");
    return data ? <CoverCard book={data} canEdit={canEdit} /> : null;
  }
  qc.setQueryData(qk.admin.books.detail("b1"), book);
  const view = render(
    <QueryClientProvider client={qc}>
      <Live />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup({ applyAccept: false }), qc, ...view };
}
const input = () => screen.getByLabelText("Cover image");
const png = () => fileOf("cover.png", "image/png");
const unloads = () => fireEvent(window, new Event("beforeunload", { cancelable: true }));
const put = async (n: number) => {
  await waitFor(() => expect(FakeXhr.all).toHaveLength(n));
  return FakeXhr.all[n - 1]!;
};

beforeEach(() => {
  vi.clearAllMocks();
  calls = [];
  patches = [];
  FakeXhr.install();
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 600, height: 600, close: () => {} })));
});
afterEach(() => vi.unstubAllGlobals());

describe("CoverCard", () => {
  it("cover flow order, with progress and the upload guard", async () => {
    const { user } = setup();
    expect(screen.getByText("JPEG, PNG or WebP, up to 5 MB. Square images look best.")).toBeInTheDocument();
    expect(input()).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
    expect(unloads()).toBe(true);
    await user.upload(input(), png());
    const xhr = await put(1);
    xhr.progress(40);
    expect(screen.getByText("Uploading… 40%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByRole("button", { name: "Upload cover" })).toBeDisabled();
    expect(unloads()).toBe(false);
    expect(calls).toEqual(["presign"]);
    await xhr.finish();
    await waitFor(() => expect(h.toast).toHaveBeenCalledExactlyOnceWith("Cover updated."));
    expect(calls).toEqual(["presign", "patch"]);
    expect(patches).toEqual([{ coverKey: "covers/b1/1.png" }]);
    await waitFor(() => expect(unloads()).toBe(true));
  });

  it("a bad file never reaches the API", async () => {
    const { user } = setup();
    await user.upload(input(), fileOf("x.gif", "image/gif"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Use a JPEG, PNG or WebP image.");
    await user.upload(input(), fileOf("x.png", "image/png", 6_000_000));
    expect(await screen.findByText("This image is larger than 5 MB.")).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it("warns about a cover that is not square, and uploads it", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 600, height: 400, close: () => {} })));
    const { user } = setup();
    await user.upload(input(), png());
    await (await put(1)).finish();
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(screen.getByText("This image is 600×400. Square covers look best.")).toBeInTheDocument();
  });

  it("put failure message, and no PATCH", async () => {
    const { user } = setup();
    await user.upload(input(), png());
    await (await put(1)).finish(403);
    expect(await screen.findByRole("alert")).toHaveTextContent("The upload didn't finish. Try again.");
    expect(patches).toEqual([]);
    expect(screen.getByRole("button", { name: "Upload cover" })).toBeEnabled();
  });

  it("retry presigns again", async () => {
    const { user } = setup();
    server.use(
      http.patch(`${API}/admin/books/b1`, () => fail(400, "Cover key does not belong to this book", "INVALID_KEY"), {
        once: true,
      }),
    );
    await user.upload(input(), png());
    await (await put(1)).finish();
    expect(await screen.findByRole("alert")).toHaveTextContent("The upload didn't finish. Try again.");
    await user.upload(input(), png());
    await (await put(2)).finish();
    await waitFor(() => expect(patches).toEqual([{ coverKey: "covers/b1/2.png" }]));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a refused upload reads the permissions again", async () => {
    const { user, qc } = setup();
    qc.setQueryData(qk.permissions, { isSuperAdmin: false, permissions: [] });
    server.use(http.post(`${API}/admin/uploads/presign`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await user.upload(input(), png());
    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    expect(qc.getQueryState(qk.permissions)?.isInvalidated).toBe(true);
  });

  it("leaving during the upload aborts it and sends no PATCH", async () => {
    const { user, unmount } = setup();
    await user.upload(input(), png());
    const xhr = await put(1);
    unmount();
    expect(xhr.aborted).toBe(true);
    await xhr.finish(); // a late answer
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    expect(calls).toEqual(["presign"]);
  });

  it("a second pick while the first is still being checked replaces it", async () => {
    const checks: ((b: unknown) => void)[] = [];
    vi.stubGlobal("createImageBitmap", vi.fn(() => new Promise((r) => checks.push(r))));
    setup();
    fireEvent.change(input(), { target: { files: [fileOf("a.png", "image/png")] } });
    fireEvent.change(input(), { target: { files: [fileOf("b.png", "image/png")] } });
    await act(async () => checks.forEach((r) => r({ width: 1, height: 1, close: () => {} })));
    const xhr = await put(1);
    expect((xhr.body as File).name).toBe("b.png");
    expect(calls).toEqual(["presign"]);
  });

  it("remove cover", async () => {
    const { user } = setup({ coverKey: "covers/b1/x.png", coverUrl: "http://localhost:8333/covers/b1/x.png" });
    expect(screen.getByRole("img", { name: "Cover of The Silent Signal" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(patches).toEqual([{ coverKey: null }]));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove" })).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Upload cover" })).toHaveFocus());
  });

  it("a refused remove says so", async () => {
    const { user } = setup({ coverKey: "k", coverUrl: "http://localhost:8333/k" });
    server.use(http.patch(`${API}/admin/books/b1`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
  });

  it("no cover, no Remove; no edit rights, no controls", () => {
    const { unmount } = setup();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    unmount();
    setup({ coverUrl: "http://localhost:8333/k" }, false);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByLabelText("Cover image")).toBeNull();
  });
});
