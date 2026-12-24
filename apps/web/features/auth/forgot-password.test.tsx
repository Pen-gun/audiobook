import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { useCooldown } from "@/lib/use-cooldown";
import { OFFLINE } from "@/lib/unwrap";

vi.mock("@/lib/auth-client", () => ({ authClient: { requestPasswordReset: vi.fn() } }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import { ForgotPasswordForm } from "./components/forgot-password-form";

const request = vi.mocked(authClient.requestPasswordReset);
const SUBMIT = "Send reset link";

function setup(returnTo = "/") {
  return { user: userEvent.setup(), ...render(<ForgotPasswordForm returnTo={returnTo} />) };
}
async function submit(user: ReturnType<typeof userEvent.setup>, email = "ada@example.com") {
  await user.type(screen.getByLabelText("Email"), email);
  await user.click(screen.getByRole("button", { name: SUBMIT }));
}

beforeEach(() => {
  vi.clearAllMocks();
  request.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("ForgotPasswordForm form", () => {
  it("shows the heading, a required post form that skips native validation", () => {
    const { container } = setup();
    expect(screen.getByRole("heading", { level: 1, name: "Reset your password" })).toBeInTheDocument();
    expect(screen.getByText("Enter the email you signed up with and we'll send you a link.")).toBeInTheDocument();
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("novalidate");
    expect(screen.getByLabelText("Email")).toBeRequired();
  });

  it("shows the empty and invalid email errors without calling the API", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: SUBMIT }));
    expect(await screen.findByText("Enter your email.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Email")).toHaveFocus());
    await user.type(screen.getByLabelText("Email"), "nope");
    await user.click(screen.getByRole("button", { name: SUBMIT }));
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it("calls requestPasswordReset with the trimmed email and a redirectTo ending /reset-password", async () => {
    request.mockResolvedValue({ data: {}, error: null } as never);
    const { user } = setup();
    await submit(user, "  ada@example.com ");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(request).toHaveBeenCalledWith({
      email: "ada@example.com",
      redirectTo: `${window.location.origin}/reset-password`,
    });
  });

  it("submits once when submitted twice before the first settles, and goes read-only", async () => {
    let release!: (v: unknown) => void;
    request.mockReturnValue(new Promise((r) => (release = r)) as never);
    const { user, container } = setup();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    const form = container.querySelector("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: SUBMIT })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    await act(async () => release({ data: {}, error: null }));
    await screen.findByRole("heading", { level: 1, name: "Check your email" });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("shows the rate limit alert and no success view", async () => {
    request.mockResolvedValue({ data: null, error: { status: 429 } } as never);
    const { user } = setup();
    await submit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Wait a minute and try again.");
    expect(screen.queryByRole("heading", { name: "Check your email" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: SUBMIT })).not.toHaveAttribute("aria-busy");
  });

  it("shows the offline alert when the client throws a TypeError", async () => {
    request.mockRejectedValue(new TypeError("Failed to fetch"));
    const { user } = setup();
    await submit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(OFFLINE);
    expect(screen.queryByRole("heading", { name: "Check your email" })).not.toBeInTheDocument();
  });

  it("clears an old alert when the next submit is invalid", async () => {
    request.mockResolvedValue({ data: null, error: { status: 429 } } as never);
    const { user } = setup();
    await submit(user);
    await screen.findByRole("alert");
    await user.clear(screen.getByLabelText("Email"));
    await user.click(screen.getByRole("button", { name: SUBMIT }));
    expect(await screen.findByText("Enter your email.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("links back to sign-in carrying a safe returnTo", () => {
    setup("/books/x");
    const link = screen.getByRole("link", { name: "Back to sign in" });
    expect(link).toHaveAttribute("href", `/sign-in?returnTo=${encodeURIComponent("/books/x")}`);
  });

  it("links back to plain /sign-in when there is no returnTo", () => {
    setup();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/sign-in");
  });
});

describe("ForgotPasswordForm success view", () => {
  it("shows the same rendered view, with no toast or console output, for an accepted request and for an unknown-email error", async () => {
    const spies = (["log", "info", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    try {
      const consoleCalls = () => spies.map((s) => s.mock.calls.length);
      request.mockResolvedValue({ data: { status: true }, error: null } as never);
      const first = setup("/books/x");
      await submit(first.user);
      await screen.findByRole("heading", { level: 1, name: "Check your email" });
      const okHtml = first.container.innerHTML;
      const okConsole = consoleCalls();
      expect(toast.error).not.toHaveBeenCalled();
      first.unmount();

      for (const status of [400, 404, 500]) {
        spies.forEach((s) => s.mockClear());
        request.mockResolvedValue({ data: null, error: { status, code: "USER_NOT_FOUND" } } as never);
        const next = setup("/books/x");
        await submit(next.user);
        await screen.findByRole("heading", { level: 1, name: "Check your email" });
        expect(next.container.innerHTML).toBe(okHtml);
        expect(toast.error).not.toHaveBeenCalled();
        expect(consoleCalls()).toEqual(okConsole);
        next.unmount();
      }
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });

  it("shows the wording, moves focus to the heading and keeps the sign-in link", async () => {
    request.mockResolvedValue({ data: {}, error: null } as never);
    const { user } = setup("/books/x");
    await submit(user);
    const h1 = await screen.findByRole("heading", { level: 1, name: "Check your email" });
    await waitFor(() => expect(h1).toHaveFocus());
    expect(
      screen.getByText(
        "If an account exists for ada@example.com, we've sent a link to reset your password. It may take a minute to arrive.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute(
      "href",
      `/sign-in?returnTo=${encodeURIComponent("/books/x")}`,
    );
  });

  it("echoes the submitted, trimmed email verbatim as wrapping text", async () => {
    request.mockResolvedValue({ data: {}, error: null } as never);
    const long = `${"a".repeat(60)}+tag@example.com`;
    const { user } = setup();
    await submit(user, `  ${long} `);
    const body = await screen.findByText(`If an account exists for ${long}, we've sent a link to reset your password. It may take a minute to arrive.`);
    expect(body.className).toContain("break-words");
  });

  describe("send again", () => {
    async function succeed() {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      request.mockResolvedValue({ data: {}, error: null } as never);
      const ctx = setup();
      await submit(ctx.user);
      await screen.findByRole("heading", { level: 1, name: "Check your email" });
      return ctx;
    }

    it("starts cooling at the first accepted submit, reads Sent and ignores clicks", async () => {
      const { user } = await succeed();
      const sent = screen.getByRole("button", { name: "Sent" });
      expect(sent).toHaveAttribute("aria-disabled", "true");
      await user.click(sent);
      expect(request).toHaveBeenCalledTimes(1);
    });

    it("offers Send again after 60 seconds and repeats the request for the same email", async () => {
      const { user } = await succeed();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(59_000);
      });
      expect(screen.getByRole("button", { name: "Sent" })).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000);
      });
      await user.click(screen.getByRole("button", { name: "Send again" }));
      await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
      expect(request).toHaveBeenLastCalledWith({
        email: "ada@example.com",
        redirectTo: `${window.location.origin}/reset-password`,
      });
      expect(await screen.findByRole("button", { name: "Sent" })).toBeInTheDocument();
    });

    it("a resend rejected with 429 shows the alert and does not start the cooldown", async () => {
      const { user } = await succeed();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      request.mockResolvedValue({ data: null, error: { status: 429 } } as never);
      await user.click(screen.getByRole("button", { name: "Send again" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Wait a minute and try again.");
      await waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
      expect(screen.getByRole("button", { name: "Send again" })).toBeEnabled();
    });

    it("a resend with a network failure shows the offline alert and does not start the cooldown", async () => {
      const { user } = await succeed();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      request.mockRejectedValue(new TypeError("Failed to fetch"));
      await user.click(screen.getByRole("button", { name: "Send again" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(OFFLINE);
      expect(screen.getByRole("button", { name: "Send again" })).toBeEnabled();
    });

    it("treats other resend errors as sent and clears an earlier alert", async () => {
      const { user } = await succeed();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      request.mockResolvedValueOnce({ data: null, error: { status: 429 } } as never);
      await user.click(screen.getByRole("button", { name: "Send again" }));
      await screen.findByRole("alert");
      request.mockResolvedValueOnce({ data: null, error: { status: 404 } } as never);
      await user.click(screen.getByRole("button", { name: "Send again" }));
      expect(await screen.findByRole("button", { name: "Sent" })).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});

describe("forgot-password page", () => {
  it("passes the first returnTo to the form, defaulting to home, with no redirect", async () => {
    const el = (await ForgotPasswordPage({ searchParams: Promise.resolve({ returnTo: ["/library", "/x"] }) })) as ReactElement;
    expect((el.props as { returnTo: string }).returnTo).toBe("/library");
    const plain = (await ForgotPasswordPage({ searchParams: Promise.resolve({}) })) as ReactElement;
    expect((plain.props as { returnTo: string }).returnTo).toBe("/");
  });
});

describe("useCooldown", () => {
  it("cools from start() until ms have passed", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useCooldown(1000));
    expect(result.current.cooling).toBe(false);
    act(() => result.current.start());
    expect(result.current.cooling).toBe(true);
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(result.current.cooling).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.cooling).toBe(false);
    act(() => result.current.start());
    expect(result.current.cooling).toBe(true);
  });
});
