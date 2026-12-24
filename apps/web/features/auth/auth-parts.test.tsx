import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError } from "@/lib/api-error";
import { authClient } from "@/lib/auth-client";
import { OFFLINE } from "@/lib/unwrap";
import { authErrorMessage } from "./auth-error";
import { AuthField } from "./components/auth-field";
import { AuthHeading } from "./components/auth-heading";
import { FormAlert } from "./components/form-alert";
import { GoogleButton } from "./components/google-button";
import { OrDivider } from "./components/or-divider";
import { PasswordInput } from "./components/password-input";

const env = vi.hoisted(() => ({ GOOGLE_AUTH_ENABLED: true }));
vi.mock("@/lib/env", () => ({
  API_URL: "http://localhost:3000",
  get GOOGLE_AUTH_ENABLED() {
    return env.GOOGLE_AUTH_ENABLED;
  },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signIn: { social: vi.fn() } } }));

const social = vi.mocked(authClient.signIn.social);
const GOOGLE_COPY = "Google sign-in didn't work. Try again or use your email.";

beforeEach(() => {
  env.GOOGLE_AUTH_ENABLED = true;
  social.mockReset();
  vi.mocked(toast.error).mockClear();
});

describe("authErrorMessage", () => {
  it("maps sign-in credential errors", () => {
    const mismatch = "That email and password don't match. Try again or reset your password.";
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" }, "sign-in")).toBe(mismatch);
    expect(authErrorMessage({ status: 401 }, "sign-in")).toBe(mismatch);
  });

  it("maps banned, rate limit and unknown", () => {
    expect(authErrorMessage({ status: 403, code: "BANNED" }, "sign-in")).toBe("This account has been suspended.");
    expect(authErrorMessage({ status: 429 }, "sign-in")).toBe("Too many attempts. Wait a minute and try again.");
    expect(authErrorMessage({ status: 500 }, "sign-in")).toBe("Something went wrong. Try again.");
    expect(authErrorMessage(null, "sign-in")).toBe("Something went wrong. Try again.");
  });

  it("uses the offline message for status 0 and thrown fetch failures", () => {
    expect(authErrorMessage({ status: 0 }, "sign-up")).toBe(OFFLINE);
    expect(authErrorMessage(new TypeError("Failed to fetch"), "reset")).toBe(OFFLINE);
    expect(authErrorMessage(new ApiError("x", 0), "sign-in")).toBe(OFFLINE);
  });

  it("does not treat a 401 as a credential mismatch outside sign-in", () => {
    expect(authErrorMessage({ status: 401 }, "sign-up")).toBe("Something went wrong. Try again.");
    expect(authErrorMessage({ status: 429 }, "reset")).toBe("Too many attempts. Wait a minute and try again.");
  });
});

describe("AuthField", () => {
  it("puts the error directly under the control when there is no helper", () => {
    render(<AuthField id="n" label="Name" error="Required.">{(c) => <input {...c} />}</AuthField>);
    expect(screen.getByText("Required.").className).toContain("row-start-3");
  });

  it("keeps the error below the helper when there is one", () => {
    render(
      <AuthField id="p" label="Password" helper="Help." error="Bad.">
        {(c) => <input {...c} />}
      </AuthField>,
    );
    expect(screen.getByText("Help.").className).toContain("row-start-3");
    expect(screen.getByText("Bad.").className).toContain("row-start-4");
  });
});

describe("AuthHeading", () => {
  it("renders the h1 and sub", () => {
    render(<AuthHeading title="Welcome back" sub="Sign in to keep listening." />);
    expect(screen.getByRole("heading", { level: 1, name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByText("Sign in to keep listening.")).toBeInTheDocument();
  });
});

describe("PasswordInput", () => {
  function Harness({ onSubmit }: { onSubmit: (v: { password: string }) => void }) {
    const { register, handleSubmit } = useForm<{ password: string }>();
    return (
      <form onSubmit={handleSubmit((v) => onSubmit(v))}>
        <label htmlFor="pw">Password</label>
        <PasswordInput id="pw" autoComplete="current-password" aria-invalid {...register("password")} />
        <button type="submit">go</button>
      </form>
    );
  }

  it("toggles type and aria-pressed, keeping the typed value", async () => {
    const user = userEvent.setup();
    const submit = vi.fn();
    render(<Harness onSubmit={submit} />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "current-password");
    expect(input).toHaveAttribute("aria-invalid", "true");
    await user.type(input, "hunter22");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    const hide = screen.getByRole("button", { name: "Hide password" });
    expect(input).toHaveAttribute("type", "text");
    expect(hide).toHaveAttribute("aria-pressed", "true");
    expect(input).toHaveValue("hunter22");

    await user.click(hide);
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveValue("hunter22");

    // register()'s ref reaches the input: RHF reads the value on submit.
    await user.click(screen.getByRole("button", { name: "go" }));
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ password: "hunter22" }));
  });

  it("the toggle is not a submit button", async () => {
    const submit = vi.fn();
    render(<Harness onSubmit={submit} />);
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(submit).not.toHaveBeenCalled();
  });
});

describe("FormAlert", () => {
  it("renders nothing without a message", () => {
    render(<FormAlert message={null} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("focuses when a message appears, and again after being cleared and re-shown", () => {
    const { rerender } = render(<FormAlert message={null} />);
    rerender(<FormAlert message="Nope" />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Nope");
    expect(alert).toHaveAttribute("tabindex", "-1");
    expect(alert).toHaveFocus();

    alert.blur();
    rerender(<FormAlert message={null} />);
    rerender(<FormAlert message="Nope" />);
    expect(screen.getByRole("alert")).toHaveFocus();
  });
});

describe("GoogleButton and OrDivider", () => {
  it("render nothing when the flag is off", () => {
    env.GOOGLE_AUTH_ENABLED = false;
    const { container } = render(
      <>
        <OrDivider />
        <GoogleButton returnTo="/library" />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("render together when the flag is on", () => {
    render(
      <>
        <OrDivider />
        <GoogleButton returnTo="/library" />
      </>,
    );
    expect(screen.getByText("or")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
  });

  it("starts Google sign-in with absolute, safe callback URLs", () => {
    social.mockReturnValue(new Promise(() => {}) as never);
    render(<GoogleButton returnTo="/books/x" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(social).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: `${window.location.origin}/books/x`,
      errorCallbackURL: `${window.location.origin}/sign-in?error=google&returnTo=%2Fbooks%2Fx`,
    });
  });

  it("keeps the returnTo on the error callback so a failed attempt keeps the visitor's place", () => {
    social.mockReturnValue(new Promise(() => {}) as never);
    render(<GoogleButton returnTo="/books/x?a=1" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(social).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCallbackURL: `${window.location.origin}/sign-in?error=google&returnTo=${encodeURIComponent("/books/x?a=1")}`,
      }),
    );
  });

  it("sanitises an unsafe returnTo", () => {
    social.mockReturnValue(new Promise(() => {}) as never);
    render(<GoogleButton returnTo="https://evil.com" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(social).toHaveBeenCalledWith(
      expect.objectContaining({
        callbackURL: `${window.location.origin}/`,
        errorCallbackURL: `${window.location.origin}/sign-in?error=google`,
      }),
    );
  });

  it("ignores a second click while redirecting", () => {
    social.mockReturnValue(new Promise(() => {}) as never);
    render(<GoogleButton returnTo="/" />);
    const btn = screen.getByRole("button", { name: "Continue with Google" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(social).toHaveBeenCalledTimes(1);
  });

  it("toasts and re-enables when signIn.social returns an error", async () => {
    social.mockResolvedValue({ data: null, error: { status: 500, statusText: "x" } } as never);
    render(<GoogleButton returnTo="/" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(GOOGLE_COPY));
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  });

  it("toasts and re-enables when signIn.social throws", async () => {
    social.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<GoogleButton returnTo="/" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(GOOGLE_COPY));
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  });
});
