import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { VerifyEmailBanner } from "./components/verify-email-banner";
import { resetResendVerification, useResendVerification } from "./hooks/use-resend-verification";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/auth-client", () => ({
  authClient: { sendVerificationEmail: vi.fn() },
}));

const send = vi.mocked(authClient.sendVerificationEmail);
const KEY = "earmark.verifyBanner.dismissed.u1";

const me = (emailVerified: boolean) =>
  ok({
    user: { id: "u1", name: "Ann", email: "ann@example.com", image: null, emailVerified, isSuperAdmin: false },
  });

let qc: QueryClient;
function renderBanner() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <VerifyEmailBanner />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetResendVerification();
  send.mockReset();
  send.mockResolvedValue({ data: { status: true }, error: null } as never);
  vi.mocked(toast.error).mockClear();
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("VerifyEmailBanner", () => {
  it("banner shows for unverified", async () => {
    server.use(http.get(`${API}/me`, () => me(false)));
    renderBanner();
    expect(await screen.findByText("Verify your email to start listening.")).toBeInTheDocument();
  });

  it("refetches me when the tab becomes visible and hides once verified elsewhere", async () => {
    let verified = false;
    let calls = 0;
    server.use(
      http.get(`${API}/me`, () => {
        calls++;
        return me(verified);
      }),
    );
    renderBanner();
    expect(await screen.findByText("Verify your email to start listening.")).toBeInTheDocument();
    expect(calls).toBe(1);

    verified = true;
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(screen.queryByText("Verify your email to start listening.")).not.toBeInTheDocument());
    expect(calls).toBe(2);
  });

  it("does not refetch on visibilitychange when the tab is hidden", async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/me`, () => {
        calls++;
        return me(false);
      }),
    );
    renderBanner();
    await screen.findByText("Verify your email to start listening.");
    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
    spy.mockRestore();
  });

  it("banner hidden for verified and signed out", async () => {
    server.use(http.get(`${API}/me`, () => me(true)));
    const a = renderBanner();
    await new Promise((r) => setTimeout(r, 50));
    expect(a.container).toBeEmptyDOMElement();
    a.unmount();
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const b = renderBanner();
    await new Promise((r) => setTimeout(r, 50));
    expect(b.container).toBeEmptyDOMElement();
  });

  it("dismiss hides for session", async () => {
    server.use(http.get(`${API}/me`, () => me(false)));
    renderBanner();
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Verify your email to start listening.")).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(KEY)).toBe("1");
  });

  it("stays hidden when already dismissed this session", async () => {
    server.use(http.get(`${API}/me`, () => me(false)));
    window.sessionStorage.setItem(KEY, "1");
    const view = renderBanner();
    await new Promise((r) => setTimeout(r, 50));
    expect(view.container).toBeEmptyDOMElement();
  });

  it.each([
    ["with", false],
    ["without", true],
  ])("one user's dismissal does not hide it from the next user (%s storage: %s)", async (_name, broken) => {
    if (broken) {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("denied");
      });
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("denied");
      });
    }
    server.use(http.get(`${API}/me`, () => me(false)));
    renderBanner();
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Verify your email to start listening.")).not.toBeInTheDocument();
    act(() => {
      qc.setQueryData(qk.me, { user: { id: "u2", email: "bob@example.com", emailVerified: false }, roles: [] });
    });
    expect(await screen.findByText("Verify your email to start listening.")).toBeInTheDocument();
  });

  it("banner survives storage errors", async () => {
    server.use(http.get(`${API}/me`, () => me(false)));
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    renderBanner();
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Verify your email to start listening.")).not.toBeInTheDocument();
  });

  it("resend disables for 60s", async () => {
    server.use(http.get(`${API}/me`, () => me(false)));
    renderBanner();
    const button = await screen.findByRole("button", { name: "Resend email" });
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ email: "ann@example.com" });
    expect(screen.getByRole("button", { name: "Email sent" })).toBeDisabled();
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole("button", { name: "Resend email" })).toBeEnabled();
  });
});

describe("useResendVerification", () => {
  it("keeps the cooldown across unmount and remount", async () => {
    const first = renderHook(() => useResendVerification("a@example.com"));
    await act(async () => first.result.current.send());
    expect(first.result.current.state).toBe("sent");
    first.unmount();
    const second = renderHook(() => useResendVerification("a@example.com"));
    expect(second.result.current.state).toBe("sent");
    await act(async () => second.result.current.send());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("returns to idle and toasts when sending fails", async () => {
    send.mockResolvedValue({ data: null, error: { message: "Too many requests" } } as never);
    const { result } = renderHook(() => useResendVerification("b@example.com"));
    await act(async () => result.current.send());
    expect(result.current.state).toBe("idle");
    expect(toast.error).toHaveBeenCalledWith("Too many requests");
  });
});
