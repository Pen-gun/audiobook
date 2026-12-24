import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { OFFLINE } from "@/lib/unwrap";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

vi.mock("@/lib/auth-client", () => ({ authClient: { resetPassword: vi.fn() } }));

import ResetPasswordPage, { metadata } from "@/app/(auth)/reset-password/page";
import { ResetPasswordForm } from "./components/reset-password-form";
import { resetPasswordSchema } from "./schemas";

let qc: QueryClient;
function render(ui: ReactElement) {
  return rtlRender(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const reset = vi.mocked(authClient.resetPassword);
const SUBMIT = "Change password";
const EXPIRED = "This reset link has expired";
const GOOD = "correct horse";

function setup(token: string | undefined) {
  return { user: userEvent.setup(), ...render(<ResetPasswordForm token={token} />) };
}
async function fill(user: ReturnType<typeof userEvent.setup>, password: string, confirm: string) {
  if (password) await user.type(screen.getByLabelText("New password"), password);
  if (confirm) await user.type(screen.getByLabelText("Confirm new password"), confirm);
}
async function submit(user: ReturnType<typeof userEvent.setup>, password = GOOD, confirm = password) {
  await fill(user, password, confirm);
  await user.click(screen.getByRole("button", { name: SUBMIT }));
}
const heading = (name: string) => screen.getByRole("heading", { level: 1, name });

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.clearAllMocks();
  reset.mockReset();
});

describe("reset-password page", () => {
  it("uses the first token of an array", async () => {
    render(await ResetPasswordPage({ searchParams: Promise.resolve({ token: ["a", "b"] }) }));
    expect(screen.getByLabelText("New password")).toBeInTheDocument();
  });

  it("sends the URL token to resetPassword on submit", async () => {
    reset.mockResolvedValue({ data: {}, error: null } as never);
    const user = userEvent.setup();
    render(await ResetPasswordPage({ searchParams: Promise.resolve({ token: "from-url" }) }));
    await submit(user);
    await waitFor(() => expect(reset).toHaveBeenCalledWith({ newPassword: GOOD, token: "from-url" }));
  });

  it("shows expired for an empty token, and for any error param even with a token", async () => {
    const { unmount } = render(await ResetPasswordPage({ searchParams: Promise.resolve({ token: "" }) }));
    expect(heading(EXPIRED)).toBeInTheDocument();
    unmount();
    render(await ResetPasswordPage({ searchParams: Promise.resolve({ token: "t", error: "INVALID_TOKEN" }) }));
    expect(heading(EXPIRED)).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("has the page title", () => {
    expect(metadata).toEqual({ title: "New password" });
  });
});

describe("ResetPasswordForm", () => {
  it("no token shows expired without the form, and does not steal focus", () => {
    setup(undefined);
    expect(heading(EXPIRED)).toBeInTheDocument();
    expect(heading(EXPIRED)).not.toHaveFocus();
    expect(screen.queryByLabelText("New password")).toBeNull();
    expect(screen.getByText("Reset links work once and expire after a while. Request a new one.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/forgot-password");
  });

  it("renders the form with required post fields, helper and autocomplete", () => {
    const { container } = setup("tok123");
    expect(heading("Choose a new password")).toBeInTheDocument();
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("novalidate");
    for (const label of ["New password", "Confirm new password"]) {
      const input = screen.getByLabelText(label);
      expect(input).toHaveAttribute("autocomplete", "new-password");
      expect(input).toBeRequired();
    }
    expect(screen.getByLabelText("New password")).toHaveAccessibleDescription("At least 8 characters.");
  });

  it("gives each toggle a distinct accessible name", () => {
    setup("tok123");
    expect(screen.getByRole("button", { name: "Show new password" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show password confirmation" })).toBeInTheDocument();
  });

  it("shows a mismatch error, including a trailing-space difference", async () => {
    const { user } = setup("tok123");
    await submit(user, GOOD, GOOD + " ");
    expect(await screen.findByText("The passwords don't match.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Confirm new password")).toHaveFocus());
    expect(reset).not.toHaveBeenCalled();
  });

  it("shows a short-password error", async () => {
    const { user } = setup("tok123");
    await submit(user, "short");
    expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("New password")).toHaveFocus());
    expect(reset).not.toHaveBeenCalled();
  });

  it("an empty submit reports the password; a filled password with an empty confirm reports a mismatch", async () => {
    const { user } = setup("tok123");
    await user.click(screen.getByRole("button", { name: SUBMIT }));
    expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
    expect(screen.queryByText("The passwords don't match.")).toBeNull();
    await fill(user, GOOD, "");
    await user.click(screen.getByRole("button", { name: SUBMIT }));
    expect(await screen.findByText("The passwords don't match.")).toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();
  });

  it("zod reports a short password and a mismatch together", () => {
    const r = resetPasswordSchema.safeParse({ password: "short", confirm: "other" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual(["confirm", "password"]);
  });

  it("submits the token and password and shows the success view with focus on its h1", async () => {
    reset.mockResolvedValue({ data: { status: true }, error: null } as never);
    const { user } = setup("tok123");
    await submit(user);
    const heading_ = await screen.findByRole("heading", { level: 1, name: "Your password has been changed" });
    await waitFor(() => expect(heading_).toHaveFocus());
    expect(reset).toHaveBeenCalledWith({ newPassword: GOOD, token: "tok123" });
    expect(screen.getByText("Sign in with your new password.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("clears the signed-in identity on success, since the API ended every session", async () => {
    reset.mockResolvedValue({ data: { status: true }, error: null } as never);
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthenticated")));
    qc.setQueryData(qk.me, { user: { id: "u1" }, roles: [] });
    const { user } = setup("tok123");
    await submit(user);
    await screen.findByRole("heading", { level: 1, name: "Your password has been changed" });
    expect(qc.getQueryData(qk.me)).toBeNull();
  });

  it("keeps a different account signed in when the reset was for someone else", async () => {
    const other = { user: { id: "u2", name: "Bea", email: "b@x.com", image: null, emailVerified: true, isSuperAdmin: false }, roles: [] };
    server.use(http.get(`${API}/me`, () => ok(other)));
    reset.mockResolvedValue({ data: { status: true }, error: null } as never);
    qc.setQueryData(qk.me, { user: { id: "u1" }, roles: [] });
    const { user } = setup("tok123");
    await submit(user);
    await screen.findByRole("heading", { level: 1, name: "Your password has been changed" });
    expect(qc.getQueryData(qk.me)).toEqual(other);
  });

  it("keeps the identity when the reset fails", async () => {
    reset.mockResolvedValue({ data: null, error: { status: 429, message: "Too many" } } as never);
    qc.setQueryData(qk.me, { user: { id: "u1" }, roles: [] });
    const { user } = setup("tok123");
    await submit(user);
    await waitFor(() => expect(reset).toHaveBeenCalled());
    expect(qc.getQueryData(qk.me)).toEqual({ user: { id: "u1" }, roles: [] });
  });

  it.each([
    ["INVALID_TOKEN", 400],
    ["TOKEN_EXPIRED", 400],
    ["SOMETHING", 401],
    ["OTHER", 400],
  ])("API %s (%i) swaps to the expired view with focus", async (code, status) => {
    reset.mockResolvedValue({ data: null, error: { code, status } } as never);
    const { user } = setup("tok123");
    await submit(user);
    const heading_ = await screen.findByRole("heading", { level: 1, name: EXPIRED });
    await waitFor(() => expect(heading_).toHaveFocus());
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it.each([
    ["PASSWORD_TOO_SHORT", "Use at least 8 characters."],
    ["PASSWORD_TOO_LONG", "Use 128 characters or fewer."],
  ])("%s on a 400 is a field error, not expiry", async (code, message) => {
    reset.mockResolvedValue({ data: null, error: { code, status: 400 } } as never);
    const { user } = setup("tok123");
    await submit(user);
    expect(await screen.findByText(message)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("New password")).toHaveFocus());
    expect(screen.queryByRole("heading", { name: EXPIRED })).toBeNull();
  });

  it("429 shows an alert and keeps the form", async () => {
    reset.mockResolvedValue({ data: null, error: { status: 429 } } as never);
    const { user } = setup("tok123");
    await submit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Wait a minute and try again.");
    expect(screen.getByLabelText("New password")).toBeInTheDocument();
  });

  it("a 500 shows the generic alert, and a thrown network error shows OFFLINE", async () => {
    reset.mockResolvedValueOnce({ data: null, error: { status: 500 } } as never);
    const { user } = setup("tok123");
    await submit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    reset.mockRejectedValueOnce(new TypeError("fetch failed"));
    await user.click(screen.getByRole("button", { name: SUBMIT }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(OFFLINE));
  });

  it("sends one request on a double submit and goes readOnly while pending", async () => {
    let resolve!: (v: unknown) => void;
    reset.mockReturnValue(new Promise((r) => (resolve = r)) as never);
    const { user } = setup("tok123");
    await submit(user);
    await user.click(screen.getByRole("button", { name: SUBMIT }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("New password")).toHaveAttribute("readonly");
    resolve({ data: {}, error: null });
    await screen.findByRole("heading", { name: "Your password has been changed" });
  });
});
