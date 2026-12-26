import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { OFFLINE } from "@/lib/unwrap";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ replace: vi.fn(), getServerMe: vi.fn(), refresh: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: h.replace, refresh: h.refresh }),
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/server/session", () => ({ getServerMe: () => h.getServerMe() }));
vi.mock("@/lib/env", () => ({ API_URL: "http://localhost:3000", GOOGLE_AUTH_ENABLED: false }));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signUp: { email: vi.fn() },
    signIn: { social: vi.fn(), email: vi.fn() },
    sendVerificationEmail: vi.fn(),
  },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import SignUpPage from "@/app/(auth)/sign-up/page";
import { resetResendVerification } from "./hooks/use-resend-verification";
import { SignUpForm } from "./components/sign-up-form";

const signUpEmail = vi.mocked(authClient.signUp.email);
const signInEmail = vi.mocked(authClient.signIn.email);
const sendVerification = vi.mocked(authClient.sendVerificationEmail);
const me = { user: { id: "u1", name: "Ada", email: "ada@example.com", image: null }, roles: [] };

let qc: QueryClient;
function setup(returnTo = "/") {
  return {
    user: userEvent.setup(),
    ...render(
      <QueryClientProvider client={qc}>
        <SignUpForm returnTo={returnTo} />
      </QueryClientProvider>,
    ),
  };
}
async function fill(
  user: ReturnType<typeof userEvent.setup>,
  v: { name?: string; email?: string; password?: string } = {},
) {
  await user.click(screen.getByLabelText("Name"));
  await user.paste(v.name ?? "Ada");
  await user.click(screen.getByLabelText("Email"));
  await user.paste(v.email ?? "ada@example.com");
  await user.click(screen.getByLabelText("Password"));
  await user.paste(v.password ?? "pw-123456");
}
async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, v: Parameters<typeof fill>[1] = {}) {
  await fill(user, v);
  await user.click(screen.getByRole("button", { name: "Create account" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  signUpEmail.mockReset();
  signInEmail.mockReset();
  signInEmail.mockResolvedValue({ data: {}, error: null } as never);
  sendVerification.mockReset();
  resetResendVerification();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  server.use(http.get(`${API}/me`, () => ok(me)));
});
afterEach(() => vi.useRealTimers());

describe("SignUpForm validation", () => {
  it("empty submit shows three errors and focuses name", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Enter your email.")).toBeInTheDocument();
    expect(screen.getByText("Use at least 8 characters.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Enter your name.");
    expect(signUpEmail).not.toHaveBeenCalled();
  });

  it("rejects a 7 character password: the error replaces the helper", async () => {
    const { user } = setup();
    await fillAndSubmit(user, { password: "1234567" });
    expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Use at least 8 characters.");
    expect(screen.queryByText("At least 8 characters.")).not.toBeInTheDocument();
    expect(signUpEmail).not.toHaveBeenCalled();
  });

  it("rejects a blank name", async () => {
    const { user } = setup();
    await fillAndSubmit(user, { name: "   " });
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(signUpEmail).not.toHaveBeenCalled();
  });

  it("rejects a name over 100 characters and a password over 128", async () => {
    const { user } = setup();
    await fill(user, { name: "a".repeat(101), password: "p".repeat(129) });
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Use 100 characters or fewer.")).toBeInTheDocument();
    expect(screen.getByText("Use 128 characters or fewer.")).toBeInTheDocument();
    expect(signUpEmail).not.toHaveBeenCalled();
  });

  it("is a post form that skips native validation, with required inputs and new-password", () => {
    const { container } = setup();
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("novalidate");
    for (const label of ["Name", "Email", "Password"]) expect(screen.getByLabelText(label)).toBeRequired();
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Name")).toHaveAttribute("autocomplete", "name");
  });
});

describe("SignUpForm submit", () => {
  it("sends the trimmed name and email but the password untouched", async () => {
    signUpEmail.mockResolvedValue({ data: {}, error: null } as never);
    const { user } = setup();
    await fillAndSubmit(user, { name: "  Ada  ", email: "  ada@example.com ", password: " pass word " });
    await waitFor(() =>
      expect(signUpEmail).toHaveBeenCalledWith({ name: "Ada", email: "ada@example.com", password: " pass word " }),
    );
  });

  it("submits once when submitted twice before the first settles", async () => {
    let release!: (v: unknown) => void;
    signUpEmail.mockReturnValue(new Promise((r) => (release = r)) as never);
    const { user, container } = setup();
    await fill(user);
    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(signUpEmail).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Create account" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByLabelText("Name")).toHaveAttribute("readonly");
    release({ data: null, error: { status: 500 } });
    await screen.findByRole("alert");
    expect(signUpEmail).toHaveBeenCalledTimes(1);
  });

  it.each(["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"])(
    "%s shows the taken-email error with a sign-in link and focuses email",
    async (code) => {
      signUpEmail.mockResolvedValue({ data: null, error: { status: 422, code } } as never);
      const { user } = setup("/books/x");
      await fillAndSubmit(user);
      expect(await screen.findByText(/An account with this email already exists\./)).toBeInTheDocument();
      const link = screen.getByRole("link", { name: "Sign in instead" });
      expect(link).toHaveAttribute("href", `/sign-in?returnTo=${encodeURIComponent("/books/x")}`);
      const email = screen.getByLabelText("Email");
      await waitFor(() => expect(email).toHaveFocus());
      expect(email).toHaveAttribute("aria-invalid", "true");
      expect(email).toHaveAccessibleDescription("An account with this email already exists. Sign in instead");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Create account" })).not.toHaveAttribute("aria-busy");
    },
  );

  it("omits returnTo from the sign-in link when it is the home page", async () => {
    signUpEmail.mockResolvedValue({ data: null, error: { status: 422, code: "USER_ALREADY_EXISTS" } } as never);
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("link", { name: "Sign in instead" })).toHaveAttribute("href", "/sign-in");
  });

  it("maps the server's short and long password codes to the field errors", async () => {
    signUpEmail.mockResolvedValueOnce({ data: null, error: { status: 400, code: "PASSWORD_TOO_SHORT" } } as never);
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Password")).toHaveFocus());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    signUpEmail.mockResolvedValueOnce({ data: null, error: { status: 400, code: "PASSWORD_TOO_LONG" } } as never);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Use 128 characters or fewer.")).toBeInTheDocument();
    expect(screen.queryByText("Use at least 8 characters.", { selector: "p[id$=error]" })).not.toBeInTheDocument();
  });

  it("shows the rate limit alert", async () => {
    signUpEmail.mockResolvedValue({ data: null, error: { status: 429 } } as never);
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Wait a minute and try again.");
  });

  it("shows the offline alert when the client throws a TypeError", async () => {
    signUpEmail.mockRejectedValue(new TypeError("Failed to fetch"));
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(OFFLINE);
    expect(screen.getByRole("button", { name: "Create account" })).not.toHaveAttribute("aria-busy");
  });

  it("clears an old alert when the next submit is invalid", async () => {
    signUpEmail.mockResolvedValue({ data: null, error: { status: 500 } } as never);
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    await user.clear(screen.getByLabelText("Name"));
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("SignUpForm chrome", () => {
  it("links to sign-in carrying a safe returnTo", () => {
    setup("/books/x");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      `/sign-in?returnTo=${encodeURIComponent("/books/x")}`,
    );
  });

  it("underlines the inline link so it is not told apart by colour alone", () => {
    setup("/books/x");
    expect(screen.getByRole("link", { name: "Sign in" }).className).toContain("underline");
  });

  it("falls back to a plain sign-in link for an unsafe returnTo", () => {
    setup("https://evil.com");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
  });
});

describe("sign-up success panel", () => {
  async function succeed(returnTo = "/books/x") {
    signUpEmail.mockResolvedValue({ data: {}, error: null } as never);
    const ctx = setup(returnTo);
    await fillAndSubmit(ctx.user, { email: "  ada@example.com " });
    await screen.findByRole("heading", { level: 1, name: "Check your email" });
    return ctx;
  }

  it("signs in with the submitted credentials after sign-up", async () => {
    await succeed();
    expect(signInEmail).toHaveBeenCalledWith({ email: "ada@example.com", password: "pw-123456" });
  });

  it.each([
    ["the sign-in is refused", () => signInEmail.mockResolvedValue({ data: null, error: { status: 401 } } as never)],
    ["the sign-in throws", () => signInEmail.mockRejectedValue(new TypeError("Failed to fetch"))],
  ])("when %s: a neutral panel that sends them to sign in, and no me", async (_name, arrange) => {
    arrange();
    const { user } = await succeed("/books/x");
    expect(screen.getByText("We sent a message to ada@example.com. Open it to continue, then sign in.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Resend email" })).not.toBeInTheDocument();
    expect(qc.getQueryData(qk.me)).toBeUndefined();
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(h.replace).toHaveBeenCalledWith(`/sign-in?returnTo=${encodeURIComponent("/books/x")}`);
  });

  it("replaces the form, shows the submitted email, focuses the heading and seeds me", async () => {
    await succeed();
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
    expect(
      screen.getByText(
        "We sent a link to ada@example.com. Open it to verify your account. You can browse while you wait.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    expect(qc.getQueryData(qk.me)).toEqual(me);
    expect(h.refresh).not.toHaveBeenCalled();
    expect(h.replace).not.toHaveBeenCalled();
  });

  it("drops everything the previous user had cached", async () => {
    qc.setQueryData(qk.bookmarks("b1"), ["another user's note"]);
    await succeed();
    expect(qc.getQueryData(qk.bookmarks("b1"))).toBeUndefined();
  });

  it("the previous user is gone even when the me lookup fails", async () => {
    server.use(http.get(`${API}/me`, () => fail(500, "boom")));
    qc.setQueryData(qk.me, { user: { id: "old" }, roles: [] });
    qc.setQueryData(qk.bookmarks("b1"), ["another user's note"]);
    await succeed();
    expect(qc.getQueryData(qk.me)).toBeUndefined();
    expect(qc.getQueryData(qk.bookmarks("b1"))).toBeUndefined();
  });

  it("still shows the panel when the me lookup fails", async () => {
    server.use(http.get(`${API}/me`, () => fail(500, "boom")));
    await succeed();
    expect(qc.getQueryData(qk.me)).toBeUndefined();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("Continue goes to returnTo, or home when it is unsafe", async () => {
    const { user, unmount } = await succeed();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(h.replace).toHaveBeenCalledWith("/books/x");
    unmount();
    h.replace.mockClear();
    const next = await succeed("https://evil.com");
    await next.user.click(screen.getByRole("button", { name: "Continue" }));
    expect(h.replace).toHaveBeenCalledWith("/");
  });

  it("resend sends for the submitted email, then shows Email sent for 60 seconds", async () => {
    sendVerification.mockResolvedValue({ data: {}, error: null } as never);
    const { user } = await succeed();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await user.click(screen.getByRole("button", { name: "Resend email" }));
    await waitFor(() => expect(sendVerification).toHaveBeenCalledWith({ email: "ada@example.com" }));
    const sent = await screen.findByRole("button", { name: "Email sent" });
    expect(sent).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByRole("button", { name: "Resend email" })).toBeEnabled();
    expect(sendVerification).toHaveBeenCalledTimes(1);
  });

  it("resend shows a loading state while sending", async () => {
    let release!: (v: unknown) => void;
    sendVerification.mockReturnValue(new Promise((r) => (release = r)) as never);
    const { user } = await succeed();
    await user.click(screen.getByRole("button", { name: "Resend email" }));
    expect(await screen.findByRole("button", { name: "Resend email" })).toHaveAttribute("aria-busy", "true");
    await act(async () => release({ data: {}, error: null }));
    expect(await screen.findByRole("button", { name: "Email sent" })).toBeDisabled();
  });
});

describe("sign-up page", () => {
  it("redirects a signed-in visitor to a safe returnTo", async () => {
    h.getServerMe.mockResolvedValue(me);
    await expect(SignUpPage({ searchParams: Promise.resolve({ returnTo: "/library" }) })).rejects.toThrow(
      /^REDIRECT:\/library$/,
    );
    await expect(SignUpPage({ searchParams: Promise.resolve({ returnTo: "https://evil.com" }) })).rejects.toThrow(
      /^REDIRECT:\/$/,
    );
  });

  it("passes the first returnTo to the form for a signed-out visitor", async () => {
    h.getServerMe.mockResolvedValue(null);
    const el = (await SignUpPage({ searchParams: Promise.resolve({ returnTo: ["/library", "/x"] }) })) as ReactElement;
    expect((el.props as { returnTo: string }).returnTo).toBe("/library");
    const plain = (await SignUpPage({ searchParams: Promise.resolve({}) })) as ReactElement;
    expect((plain.props as { returnTo: string }).returnTo).toBe("/");
  });
});
