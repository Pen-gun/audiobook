import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ API_URL: "http://localhost:3000", GOOGLE_AUTH_ENABLED: false }));
vi.mock("@/lib/auth-client", () => ({
  authClient: { verifyEmail: vi.fn(), sendVerificationEmail: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import VerifyEmailPage from "@/app/(auth)/verify-email/page";
import { resetResendVerification } from "./hooks/use-resend-verification";
import { VerifyEmailView } from "./components/verify-email-view";
import { verifyViewFor } from "./verify-state";

const verifyEmail = vi.mocked(authClient.verifyEmail);
const sendVerification = vi.mocked(authClient.sendVerificationEmail);
const meOf = (emailVerified: boolean) => ({
  user: { id: "u1", name: "Ada", email: "ada@example.com", image: null, emailVerified },
  roles: [],
});

let qc: QueryClient;
const tree = (token?: string) => (
  <QueryClientProvider client={qc}>
    <VerifyEmailView token={token} />
  </QueryClientProvider>
);
const resolveOk = () => verifyEmail.mockResolvedValue({ data: { status: true }, error: null } as never);
const resolveError = (status: number) =>
  verifyEmail.mockResolvedValue({ data: null, error: { status, statusText: "" } } as never);

beforeEach(() => {
  vi.clearAllMocks();
  verifyEmail.mockReset();
  sendVerification.mockReset();
  resetResendVerification();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
});

describe("verifyViewFor", () => {
  it("maps results to views", () => {
    expect(verifyViewFor("missing")).toBe("incomplete");
    for (const status of [400, 401, 403, 404, 410]) {
      expect(verifyViewFor({ error: { status } })).toBe("expired");
    }
    for (const status of [0, 429, 500, 503]) {
      expect(verifyViewFor({ error: { status } })).toBe("network");
    }
    expect(verifyViewFor({ error: {} })).toBe("network");
    expect(verifyViewFor("throw")).toBe("network");
    expect(verifyViewFor({})).toBe("success");
  });
});

describe("page", () => {
  it("passes the first token through", async () => {
    const el = (await VerifyEmailPage({ searchParams: Promise.resolve({ token: ["a", "b"] }) })) as {
      props: { token?: string };
    };
    expect(el.props.token).toBe("a");
  });
});

// The heading takes focus in an effect, which can run after findBy has already seen it: wait for the focus.
describe("VerifyEmailView", () => {
  it("shows the busy state while verifying, without focusing the heading", () => {
    verifyEmail.mockReturnValue(new Promise(() => {}));
    const { container } = render(tree("t"));
    const h1 = screen.getByRole("heading", { level: 1, name: "Verifying your email…" });
    expect(h1).not.toHaveFocus();
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("verifies once under StrictMode and still shows the result", async () => {
    resolveOk();
    render(<StrictMode>{tree("t")}</StrictMode>);
    expect(await screen.findByRole("heading", { name: "Your email is verified" })).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledTimes(1);
  });

  it("passes the token unchanged", async () => {
    resolveOk();
    render(tree("a+b"));
    await screen.findByRole("heading", { name: "Your email is verified" });
    expect(verifyEmail).toHaveBeenCalledWith({ query: { token: "a+b" } });
  });

  it("shows success, refreshes auth state and focuses the heading", async () => {
    resolveOk();
    server.use(http.get(`${API}/me`, () => ok(meOf(true))));
    render(tree("t"));
    const h1 = await screen.findByRole("heading", { name: "Your email is verified" });
    expect(screen.getByText("You can start listening now.")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Start listening" })).toHaveAttribute("href", "/");
    await waitFor(() => expect(h1).toHaveFocus());
    await waitFor(() => expect(qc.getQueryData(qk.me)).toMatchObject({ user: { emailVerified: true } }));
  });

  it("success while signed out: Sign in, since verifying signs nobody in", async () => {
    resolveOk();
    render(tree("t"));
    await screen.findByRole("heading", { name: "Your email is verified" });
    expect(await screen.findByText("Sign in to start listening.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?returnTo=%2F");
    expect(screen.queryByRole("link", { name: "Start listening" })).not.toBeInTheDocument();
  });

  it("still shows success when the me refresh fails", async () => {
    resolveOk();
    server.use(http.get(`${API}/me`, () => fail(500, "boom")));
    render(tree("t"));
    expect(await screen.findByRole("heading", { name: "Your email is verified" })).toBeInTheDocument();
  });

  it("expired, signed in and unverified: Send a new link, then Email sent", async () => {
    resolveError(401);
    server.use(http.get(`${API}/me`, () => ok(meOf(false))));
    sendVerification.mockResolvedValue({ data: {}, error: null } as never);
    const user = userEvent.setup();
    render(tree("t"));
    const h1 = await screen.findByRole("heading", { name: "This link has expired" });
    await waitFor(() => expect(h1).toHaveFocus());
    expect(
      screen.getByText("Verification links work once and expire after a while. Send yourself a new one."),
    ).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Send a new link" }));
    expect(sendVerification).toHaveBeenCalledWith({ email: "ada@example.com" });
    expect(await screen.findByRole("button", { name: "Email sent" })).toBeDisabled();
  });

  it("expired, signed in and verified: already verified, Start listening", async () => {
    resolveError(401);
    server.use(http.get(`${API}/me`, () => ok(meOf(true))));
    render(tree("t"));
    expect(await screen.findByText("Your email is already verified.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start listening" })).toHaveAttribute("href", "/");
    expect(screen.queryByText(/expire after a while/)).not.toBeInTheDocument();
  });

  it("expired, signed out: Sign in", async () => {
    resolveError(400);
    render(tree("t"));
    const link = await screen.findByRole("link", { name: "Sign in" });
    expect(link).toHaveAttribute("href", "/sign-in?returnTo=%2F");
  });

  it("shows no action while me is pending", async () => {
    resolveError(400);
    server.use(http.get(`${API}/me`, () => new Promise(() => {})));
    render(tree("t"));
    await screen.findByRole("heading", { name: "This link has expired" });
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("missing token: incomplete view, no verification, no focus steal", async () => {
    render(tree(undefined));
    const h1 = screen.getByRole("heading", { name: "This link is incomplete" });
    expect(h1).not.toHaveFocus();
    expect(
      screen.getByText("Open the link from your email again, or send yourself a new one."),
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(verifyEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["a rejected call", () => verifyEmail.mockRejectedValueOnce(new TypeError("fetch failed"))],
    ["a 429", () => verifyEmail.mockResolvedValueOnce({ data: null, error: { status: 429 } } as never)],
    ["a 500", () => verifyEmail.mockResolvedValueOnce({ data: null, error: { status: 500 } } as never)],
  ])("network view for %s; Try again verifies again", async (_name, first) => {
    first();
    resolveOk();
    render(tree("t"));
    expect(await screen.findByRole("heading", { name: "We couldn't verify your email" })).toBeInTheDocument();
    expect(screen.getByText("Check your connection and try again.")).toBeInTheDocument();
    // Two clicks on the same element before React re-renders: only one request may start.
    const button = screen.getByRole("button", { name: "Try again" });
    act(() => {
      button.click();
      button.click();
    });
    expect(await screen.findByRole("heading", { name: "Your email is verified" })).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledTimes(2);
  });

  it("network view: the heading takes focus", async () => {
    verifyEmail.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(tree("t"));
    const h1 = await screen.findByRole("heading", { name: "We couldn't verify your email" });
    await waitFor(() => expect(h1).toHaveFocus());
  });

  it("Try again shows the verifying view before the result", async () => {
    verifyEmail.mockRejectedValueOnce(new TypeError("fetch failed"));
    let finish!: (v: unknown) => void;
    verifyEmail.mockImplementationOnce(() => new Promise((r) => (finish = r)) as never);
    const user = userEvent.setup();
    render(tree("t"));
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    const busy = screen.getByRole("heading", { name: "Verifying your email…" });
    expect(busy).not.toHaveFocus();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    await act(async () => finish({ data: { status: true }, error: null }));
    const h1 = await screen.findByRole("heading", { name: "Your email is verified" });
    await waitFor(() => expect(h1).toHaveFocus());
  });

  it("returning to an earlier token shows its result without verifying it again", async () => {
    verifyEmail.mockResolvedValueOnce({ data: null, error: { status: 400 } } as never);
    verifyEmail.mockResolvedValueOnce({ data: { status: true }, error: null } as never);
    const { rerender } = render(tree("a"));
    expect(await screen.findByRole("heading", { name: "This link has expired" })).toBeInTheDocument();
    rerender(tree("b"));
    expect(await screen.findByRole("heading", { name: "Your email is verified" })).toBeInTheDocument();
    rerender(tree("a"));
    expect(screen.getByRole("heading", { name: "This link has expired" })).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledTimes(2);
  });

  it("returning to a token still in flight does not start a second request", async () => {
    let finishA!: (v: unknown) => void;
    verifyEmail.mockImplementationOnce(() => new Promise((r) => (finishA = r)) as never);
    verifyEmail.mockResolvedValueOnce({ data: { status: true }, error: null } as never);
    const { rerender } = render(tree("a"));
    rerender(tree("b"));
    await screen.findByRole("heading", { name: "Your email is verified" });
    rerender(tree("a"));
    expect(screen.getByRole("heading", { name: "Verifying your email…" })).toBeInTheDocument();
    await act(async () => finishA({ data: null, error: { status: 400 } }));
    expect(await screen.findByRole("heading", { name: "This link has expired" })).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledTimes(2);
  });

  it("a link for a different user than the signed-in one keeps the signed-in user", async () => {
    resolveOk();
    const other = { user: { id: "other", name: "Bo", email: "other@example.com", image: null, emailVerified: true }, roles: [] };
    server.use(http.get(`${API}/me`, () => ok(other)));
    qc.setQueryData(qk.me, other);
    qc.setQueryData(qk.bookmarks("b1"), ["the signed-in user's note"]);
    render(tree("t"));
    expect(await screen.findByRole("heading", { name: "Your email is verified" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Start listening" })).toBeInTheDocument();
    expect(qc.getQueryData<{ user: { email: string } }>(qk.me)?.user.email).toBe("other@example.com");
    expect(qc.getQueryData(qk.bookmarks("b1"))).toEqual(["the signed-in user's note"]);
  });

  it("verifies a new token and ignores a late result for the old one", async () => {
    let finishOld!: (v: unknown) => void;
    verifyEmail.mockImplementationOnce(() => new Promise((r) => (finishOld = r)) as never);
    verifyEmail.mockResolvedValueOnce({ data: { status: true }, error: null } as never);
    const { rerender } = render(tree("old"));
    rerender(tree("new"));
    expect(await screen.findByRole("heading", { name: "Your email is verified" })).toBeInTheDocument();
    await act(async () => finishOld({ data: null, error: { status: 401 } }));
    expect(screen.getByRole("heading", { name: "Your email is verified" })).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenNthCalledWith(2, { query: { token: "new" } });
  });
});
