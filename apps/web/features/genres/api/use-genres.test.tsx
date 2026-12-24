import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { qk } from "@/lib/query-keys";
import { API, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useGenres } from "./use-genres";

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

const genre = { id: "g1", name: "Poetry", slug: "poetry", bookCount: 0 };

describe("useGenres", () => {
  it("asks without `all` by default and keys the query on false", async () => {
    let url = "";
    server.use(
      http.get(`${API}/genres`, ({ request }) => {
        url = request.url;
        return ok({ genres: [genre] });
      }),
    );
    const { qc, wrapper } = setup();
    const { result } = renderHook(() => useGenres(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([genre]));
    expect(new URL(url).searchParams.has("all")).toBe(false);
    expect(qc.getQueryData(qk.genres(false))).toEqual([genre]);
  });

  it("sends all=1 for `all: true` and keys the query on true", async () => {
    let url = "";
    server.use(
      http.get(`${API}/genres`, ({ request }) => {
        url = request.url;
        return ok({ genres: [genre] });
      }),
    );
    const { qc, wrapper } = setup();
    const { result } = renderHook(() => useGenres({ all: true }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([genre]));
    expect(new URL(url).searchParams.get("all")).toBe("1");
    expect(qc.getQueryData(qk.genres(true))).toEqual([genre]);
    expect(qc.getQueryData(qk.genres(false))).toBeUndefined();
  });
});
