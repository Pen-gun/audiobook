import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act } from "react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { OFFLINE } from "@/lib/unwrap";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ replace: vi.fn(), getServerMe: vi.fn(), google: { enabled: false } }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: h.replace }),
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/server/session", () => ({ getServerMe: () => h.getServerMe() }));
vi.mock("@/lib/env", () => ({
  API_URL: "http://localhost:3000",
  get GOOGLE_AUTH_ENABLED() {
    return h.google.enabled;
  },
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { email: vi.fn(), social: vi.fn() }, signOut: vi.fn() },
}));

import SignInPage from "@/app/(auth)/sign-in/page";
import { SignInForm } from "./components/sign-in-form";

const signInEmail = vi.mocked(authClient.signIn.email);
const signOut = vi.mocked(authClient.signOut);
const me = { user: { id: "u1", name: "Ada", email: "ada@e2e.test", image: null }, roles: [] };

const MISMATCH = "That email and password don't match. Try again or reset your password.";
const SUSPENDED = "This account has been suspended.";
const GOOGLE_COPY = "Google sign-in didn't work. Try again or use your email.";

let qc: QueryClient;
function tree(props: { returnTo?: string; googleError?: boolean } = {}) {
  return (
    <QueryClientProvider client={qc}>
      <SignInForm returnTo={props.returnTo ?? "/"} googleError={props.googleError ?? false} />
    </QueryClientProvider>
  );
}
function setup(props: { returnTo?: string; googleError?: boolean } = {}) {
  return { user: userEvent.setup(), ...render(tree(props)) };
}
async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, email = "ada@e2e.test") {
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), "pw-123456");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  signInEmail.mockReset();
  signOut.mockReset();
  signOut.mockResolvedValue({ data: { success: true }, error: null } as never);
  h.google.enabled = false;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  server.use(http.get(`${API}/me`, () => ok(me)));
});

describe("SignInForm validation", () => {
  it("empty submit shows both field errors and focuses email", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const email = screen.getByLabelText("Email");
    expect(await screen.findByText("Enter your email.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    await waitFor(() => expect(email).toHaveFocus());
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAccessibleDescription("Enter your email.");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Enter your password.");
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("a bad email format shows its error", async () => {
    const { user } = setup();
    await fillAndSubmit(user, "not-an-email");
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("focuses the password when only it is invalid", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Email"), "ada@e2e.test");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByText("Enter your password.");
    await waitFor(() => expect(screen.getByLabelText("Password")).toHaveFocus());
  });

  it("is a post form that skips native validation", () => {
    const { container } = setup();
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("novalidate");
  });
});

describe("SignInForm submit", () => {
  it("trims the email", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    const { user } = setup();
    await fillAndSubmit(user, "  Ada@E2E.test  ");
    await waitFor(() => expect(signInEmail).toHaveBeenCalledWith({ email: "Ada@E2E.test", password: "pw-123456" }));
  });

  it("submits once when submitted twice before the first settles", async () => {
    let release!: (v: unknown) => void;
    signInEmail.mockReturnValue(new Promise((r) => (release = r)) as never);
    const { user, container } = setup();
    await user.type(screen.getByLabelText("Email"), "ada@e2e.test");
    await user.type(screen.getByLabelText("Password"), "pw-123456");
    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(signInEmail).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    release({ data: null, error: { status: 401 } });
    await screen.findByRole("alert");
    expect(signInEmail).toHaveBeenCalledTimes(1);
  });

  it("shows the mismatch alert and focuses it on wrong credentials", async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 401, code: "INVALID_EMAIL_OR_PASSWORD" } } as never);
    const { user } = setup();
    await fillAndSubmit(user);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(MISMATCH);
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByRole("button", { name: "Sign in" })).not.toHaveAttribute("aria-busy");
    expect(h.replace).not.toHaveBeenCalled();
  });

  it("refocuses the alert on a repeated identical failure", async () => {
    // A real request takes time; an instant mock would let React batch the null and the repeat message together.
    signInEmail.mockImplementation(
      () => new Promise((r) => setTimeout(() => r({ data: null, error: { status: 401 } }), 50)) as never,
    );
    const { user } = setup();
    await fillAndSubmit(user);
    const alert = await screen.findByRole("alert");
    await waitFor(() => expect(alert).toHaveFocus());
    await user.click(screen.getByLabelText("Email"));
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(signInEmail).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
  });

  it("shows the rate limit alert", async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 429 } } as never);
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Wait a minute and try again.");
  });

  it("shows the offline alert when the client throws a TypeError", async () => {
    signInEmail.mockRejectedValue(new TypeError("Failed to fetch"));
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(OFFLINE);
    expect(screen.getByRole("button", { name: "Sign in" })).not.toHaveAttribute("aria-busy");
  });

  it("signs out and shows the suspended alert when /me says BANNED", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    server.use(http.get(`${API}/me`, () => fail(403, "Account suspended", "BANNED")));
    const { user } = setup({ returnTo: "/books/x" });
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(SUSPENDED);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(h.replace).not.toHaveBeenCalled();
    expect(qc.getQueryData(qk.me)).toBeUndefined();
  });

  it("still shows the suspended alert when signOut itself fails", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    signOut.mockRejectedValue(new TypeError("Failed to fetch"));
    server.use(http.get(`${API}/me`, () => fail(403, "Account suspended", "BANNED")));
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(SUSPENDED);
  });

  it("shows an alert and does not redirect when the ban check fails for another reason", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    server.use(http.get(`${API}/me`, () => fail(500, "boom")));
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(signOut).not.toHaveBeenCalled();
    expect(h.replace).not.toHaveBeenCalled();
  });

  it("shows an alert and does not redirect when /me is 401 right after sign-in", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(h.replace).not.toHaveBeenCalled();
  });

  it("redirects to returnTo, seeds the me cache, and stays loading", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    const { user } = setup({ returnTo: "/books/x" });
    await fillAndSubmit(user);
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/books/x"));
    expect(qc.getQueryData(qk.me)).toEqual(me);
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("drops everything the previous user had cached, but not the me query it just seeded", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    qc.setQueryData(qk.permissions, { isSuperAdmin: true, permissions: [] });
    qc.setQueryData(qk.bookmarks("b1"), ["another user's note"]);
    const { user } = setup();
    await fillAndSubmit(user);
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/"));
    expect(qc.getQueryData(qk.permissions)).toBeUndefined();
    expect(qc.getQueryData(qk.bookmarks("b1"))).toBeUndefined();
    expect(qc.getQueryState(qk.me)?.isInvalidated).toBe(false);
    expect(qc.getQueryData(qk.me)).toEqual(me);
  });

  it("the previous user is gone even when the me lookup fails", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    server.use(http.get(`${API}/me`, () => fail(500, "boom")));
    qc.setQueryData(qk.me, { user: { id: "old" }, roles: [] });
    qc.setQueryData(qk.bookmarks("b1"), ["another user's note"]);
    const { user } = setup();
    await fillAndSubmit(user);
    await screen.findByRole("alert");
    expect(qc.getQueryData(qk.me)).toBeUndefined();
    expect(qc.getQueryData(qk.bookmarks("b1"))).toBeUndefined();
  });

  it("clears an old alert when the next submit is invalid", async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 401 } } as never);
    const { user } = setup();
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(MISMATCH);
    await user.clear(screen.getByLabelText("Password"));
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter your password.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sends an unsafe returnTo home", async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null } as never);
    const { user } = setup({ returnTo: "https://evil.com" });
    await fillAndSubmit(user);
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/"));
  });
});

describe("SignInForm chrome", () => {
  it("marks both inputs required while keeping the visible labels as they are", () => {
    setup();
    expect(screen.getByLabelText("Email")).toBeRequired();
    expect(screen.getByLabelText("Password")).toBeRequired();
    expect(screen.getByText("Email")).toHaveTextContent(/^Email$/);
    expect(screen.getByText("Password")).toHaveTextContent(/^Password$/);
  });

  it("shows the Google failure alert for ?error=google", () => {
    setup({ googleError: true });
    expect(screen.getByRole("alert")).toHaveTextContent(GOOGLE_COPY);
  });

  it("hides the Google button and divider when the flag is off, shows them when on", () => {
    const { unmount } = setup();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).not.toBeInTheDocument();
    expect(screen.queryByText("or")).not.toBeInTheDocument();
    unmount();
    h.google.enabled = true;
    setup();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(screen.getByText("or")).toBeInTheDocument();
  });

  it("toggles the password between hidden and visible", async () => {
    const { user } = setup();
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
  });

  it("carries a safe returnTo on the forgot and sign-up links", () => {
    setup({ returnTo: "/books/x?a=1" });
    const enc = encodeURIComponent("/books/x?a=1");
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", `/forgot-password?returnTo=${enc}`);
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", `/sign-up?returnTo=${enc}`);
  });

  it.each(["/", "https://evil.com", "//evil.com"])("omits returnTo from the links when it is %s", (returnTo) => {
    setup({ returnTo });
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", "/forgot-password");
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/sign-up");
  });

  it("keeps a value that was already in the DOM when React hydrates (browser autofill)", async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 401 } } as never);
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(tree());
    // The browser autofills before hydration.
    container.querySelector<HTMLInputElement>("#email")!.value = "auto@fill.test";
    container.querySelector<HTMLInputElement>("#password")!.value = "autofilled-pw";
    await act(async () => {
      hydrateRoot(container, tree());
    });
    expect(container.querySelector<HTMLInputElement>("#email")!.value).toBe("auto@fill.test");
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });
    await waitFor(() =>
      expect(signInEmail).toHaveBeenCalledWith({ email: "auto@fill.test", password: "autofilled-pw" }),
    );
    container.remove();
  });
});

describe("sign-in page", () => {
  it("redirects a signed-in visitor to a safe returnTo", async () => {
    h.getServerMe.mockResolvedValue(me);
    await expect(SignInPage({ searchParams: Promise.resolve({ returnTo: "/library" }) })).rejects.toThrow(
      /^REDIRECT:\/library$/,
    );
    for (const returnTo of ["https://evil.com", "//evil.com"]) {
      await expect(SignInPage({ searchParams: Promise.resolve({ returnTo }) })).rejects.toThrow(/^REDIRECT:\/$/);
    }
    await expect(SignInPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(/^REDIRECT:\/$/);
  });

  it("uses the first entry of an array returnTo", async () => {
    h.getServerMe.mockResolvedValue(me);
    await expect(
      SignInPage({ searchParams: Promise.resolve({ returnTo: ["/library", "/other"] }) }),
    ).rejects.toThrow(/^REDIRECT:\/library$/);
  });

  function propsOf(el: ReactElement) {
    const form = (el.props as { children: ReactElement[] }).children[1]!;
    return form.props as { returnTo: string; googleError: boolean };
  }

  it("passes returnTo and the google error to the form for a signed-out visitor", async () => {
    h.getServerMe.mockResolvedValue(null);
    const el = await SignInPage({
      searchParams: Promise.resolve({ returnTo: ["/library"], error: ["other", "google"] }),
    });
    expect(propsOf(el)).toEqual({ returnTo: "/library", googleError: true });
    const plain = await SignInPage({ searchParams: Promise.resolve({ error: "nope" }) });
    expect(propsOf(plain)).toEqual({ returnTo: "/", googleError: false });
  });
});
