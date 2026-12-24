import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetProgressSync, useProgressSync } from "@/features/player/hooks/use-progress-sync";
import { initialState, usePlayer } from "@/features/player/store";
import type { BookDetail } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { API, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useSignOut } from "./use-sign-out";

const auth = vi.hoisted(() => ({ signOut: vi.fn() }));
const leaveTo = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut: auth.signOut } }));
vi.mock("@/lib/navigation", () => ({ leaveTo }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const book = {
  id: "b1",
  slug: "b1",
  title: "Book",
  chapters: [{ id: "c1", title: "One", order: 1, durationSec: 100 }],
} as unknown as BookDetail;

let qc: QueryClient;
let events: string[];
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
/** The hook with a player host mounted next to it, as in the (main) layout. */
function setup() {
  return renderHook(
    () => {
      useProgressSync();
      return useSignOut();
    },
    { wrapper },
  );
}
function playing(position: number) {
  act(() => {
    usePlayer.getState().load(book, { positionSec: position });
    usePlayer.getState().setStatus("playing");
  });
}

beforeEach(() => {
  qc = new QueryClient();
  events = [];
  auth.signOut.mockReset();
  auth.signOut.mockImplementation(async () => {
    events.push("sign-out");
    return { data: { success: true }, error: null };
  });
  leaveTo.mockReset();
  leaveTo.mockImplementation(() => events.push("leave"));
  resetProgressSync();
  usePlayer.setState(initialState);
  server.use(
    http.put(`${API}/progress/:id`, async ({ request }) => {
      const { positionSec } = (await request.json()) as { positionSec: number };
      await new Promise((r) => setTimeout(r, 30));
      events.push(`saved ${positionSec}`);
      return ok({ progress: {} });
    }),
  );
});

describe("useSignOut", () => {
  it("ignores a second call while one is in flight, and stays pending until the page is left", async () => {
    let release!: () => void;
    auth.signOut.mockReturnValue(new Promise((r) => (release = () => r({ data: null, error: null }))));
    const { result } = setup();
    let first!: Promise<void>;
    act(() => {
      first = result.current.signOut();
      void result.current.signOut();
    });
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
    expect(result.current.pending).toBe(true);
    await act(async () => {
      release();
      await first;
    });
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(leaveTo).toHaveBeenCalledWith("/");
    expect(result.current.pending).toBe(true);
  });

  it("allows another attempt after a failure", async () => {
    auth.signOut.mockReset();
    auth.signOut.mockRejectedValue(new Error("down"));
    const { result } = setup();
    await act(() => result.current.signOut());
    expect(result.current.pending).toBe(false);
    await act(() => result.current.signOut());
    expect(auth.signOut).toHaveBeenCalledTimes(2);
    expect(leaveTo).not.toHaveBeenCalled();
  });

  it("saves progress while the session is still valid, then closes the player and leaves", async () => {
    qc.setQueryData(qk.home, "mine");
    const { result } = setup();
    playing(42);
    await act(() => result.current.signOut());
    expect(events).toEqual(["saved 42", "sign-out", "leave"]);
    expect(usePlayer.getState()).toMatchObject({ book: null, status: "idle" });
    expect(qc.getQueryData(qk.home)).toBeUndefined();
    await new Promise((r) => setTimeout(r, 50));
    expect(events).toHaveLength(3);
  });

  it("sends no progress while the sign-out request is in flight", async () => {
    auth.signOut.mockImplementation(async () => {
      events.push("sign-out");
      usePlayer.getState().pause(); // e.g. a media key; it would save with a dead session
      await new Promise((r) => setTimeout(r, 50));
      return { data: { success: true }, error: null };
    });
    const { result } = setup();
    playing(42);
    await act(() => result.current.signOut());
    await new Promise((r) => setTimeout(r, 50));
    expect(events).toEqual(["saved 42", "sign-out", "leave"]);
  });

  it("keeps the player and its syncing when sign-out fails", async () => {
    auth.signOut.mockResolvedValue({ data: null, error: { message: "nope" } });
    const { result } = setup();
    playing(42);
    await act(() => result.current.signOut());
    expect(usePlayer.getState()).toMatchObject({ status: "playing", position: 42 });
    act(() => {
      usePlayer.getState().setPosition(43);
      usePlayer.getState().pause();
    });
    await waitFor(() => expect(events).toEqual(["saved 42", "saved 43"]));
  });
});
