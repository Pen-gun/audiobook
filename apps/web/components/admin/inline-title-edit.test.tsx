import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InlineTitleEdit } from "./inline-title-edit";

function setup(onSave: (v: string) => Promise<void> = () => Promise.resolve(), extra = {}) {
  const onCancel = vi.fn();
  const save = vi.fn(onSave);
  const user = userEvent.setup();
  render(<InlineTitleEdit value="Chapter 1" maxLength={20} onSave={save} onCancel={onCancel} {...extra} />);
  return { user, save, onCancel, input: screen.getByRole("textbox") };
}

describe("InlineTitleEdit", () => {
  it("starts focused with the current value", () => {
    const { input } = setup();
    expect(input).toHaveValue("Chapter 1");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("maxlength", "20");
  });

  it("Enter saves the trimmed value", async () => {
    const { user, save, input } = setup();
    await user.clear(input);
    await user.type(input, "  Prologue {Enter}");
    expect(save).toHaveBeenCalledExactlyOnceWith("Prologue");
  });

  it("the Save button saves", async () => {
    const { user, save, input } = setup();
    await user.type(input, "!");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledExactlyOnceWith("Chapter 1!");
  });

  it("Escape and Cancel cancel without saving", async () => {
    const { user, save, onCancel } = setup();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
  });

  it("an empty title shows the error and does not save", async () => {
    const { user, save, input } = setup();
    await user.clear(input);
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Enter a title.")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(save).not.toHaveBeenCalled();
  });

  it("an unchanged title cancels instead of saving", async () => {
    const { user, save, onCancel } = setup();
    await user.keyboard("{Enter}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  it("a failed save keeps the text, shows the error, and can be retried", async () => {
    let fail = true;
    const { user, save, input } = setup(async () => {
      if (fail) throw new Error("A genre with this name already exists.");
    });
    await user.type(input, "x");
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("A genre with this name already exists.");
    expect(input).toHaveValue("Chapter 1x");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).not.toBeDisabled();
    fail = false;
    await user.keyboard("{Enter}");
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("does not save twice while a save is pending", async () => {
    let resolve!: () => void;
    const { user, save, input } = setup(() => new Promise<void>((r) => (resolve = r)));
    await user.type(input, "x");
    await user.keyboard("{Enter}{Enter}");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledTimes(1);
    resolve();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).not.toHaveAttribute("aria-busy"));
  });

  it("shows the helper under the input", () => {
    setup(undefined, { helper: "Renaming changes the Browse link." });
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("Renaming changes the Browse link.");
  });

  it("Enter that confirms an IME candidate does not save", async () => {
    const { user, save, input } = setup();
    await user.clear(input);
    await user.type(input, "Kapitel");
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(save).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(save).toHaveBeenCalledWith("Kapitel"));
  });

  it("its buttons never submit an enclosing form", () => {
    setup();
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "button");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveAttribute("type", "button");
  });
});
