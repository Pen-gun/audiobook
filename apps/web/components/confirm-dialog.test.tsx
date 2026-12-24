import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./confirm-dialog";

function Harness({
  onConfirm,
  ...rest
}: { onConfirm: () => Promise<void> } & Partial<React.ComponentProps<typeof ConfirmDialog>>) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete chapter?"
        body="This can't be undone."
        confirmLabel="Delete chapter"
        onConfirm={onConfirm}
        {...rest}
      />
      <span data-testid="state">{open ? "open" : "closed"}</span>
    </>
  );
}

const confirmBtn = () => screen.getByRole("button", { name: "Delete chapter" });

describe("ConfirmDialog", () => {
  it("shows the title, body and labels, and closes on success", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<Harness onConfirm={onConfirm} />);
    expect(screen.getByRole("dialog", { name: "Delete chapter?" })).toBeInTheDocument();
    expect(screen.getByText("This can't be undone.")).toBeInTheDocument();
    await user.click(confirmBtn());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("closed"));
  });

  it("uses the destructive variant only when asked", () => {
    const { rerender } = render(<Harness onConfirm={vi.fn()} destructive />);
    expect(confirmBtn()).toHaveAttribute("data-variant", "destructive");
    rerender(<Harness onConfirm={vi.fn()} />);
    expect(confirmBtn()).toHaveAttribute("data-variant", "primary");
  });

  it("Cancel closes without confirming", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<Harness onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
  });

  it("stays open with the error when confirming fails, and can retry", async () => {
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error("A published book must keep a chapter."));
    onConfirm.mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(<Harness onConfirm={onConfirm} />);
    await user.click(confirmBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent("A published book must keep a chapter.");
    expect(screen.getByTestId("state")).toHaveTextContent("open");
    expect(confirmBtn()).not.toBeDisabled();
    await user.click(confirmBtn());
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("closed"));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("is pending while confirming: one call, buttons busy, cannot be dismissed", async () => {
    let resolve!: () => void;
    const onConfirm = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    const user = userEvent.setup();
    render(<Harness onConfirm={onConfirm} />);
    await user.dblClick(confirmBtn());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(confirmBtn()).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("state")).toHaveTextContent("open");
    resolve();
    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("closed"));
  });

  it("shows every space of the text to type", () => {
    render(<Harness onConfirm={vi.fn()} requireText="Two  spaces" />);
    const text = screen.getByText((_, el) => el?.tagName === "STRONG" && el.textContent === "Two  spaces");
    expect(text).toHaveClass("whitespace-pre-wrap");
  });

  it("requireText keeps Confirm disabled until the text matches exactly", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<Harness onConfirm={onConfirm} requireText="Poetry" />);
    const field = screen.getByLabelText(/Type Poetry to confirm/);
    expect(confirmBtn()).toBeDisabled();
    await user.type(field, "poetry");
    expect(confirmBtn()).toBeDisabled();
    await user.clear(field);
    await user.type(field, "Poetry");
    expect(confirmBtn()).toBeEnabled();
    await user.click(confirmBtn());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("clears the typed text and the error when reopened", async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error("Nope"));
    const user = userEvent.setup();
    function Reopen() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button onClick={() => setOpen(true)}>reopen</button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title="Delete?"
            body="Body"
            confirmLabel="Delete"
            requireText="x"
            onConfirm={onConfirm}
          />
        </>
      );
    }
    render(<Reopen />);
    await user.type(screen.getByLabelText(/Type x to confirm/), "x");
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "reopen" }));
    expect(screen.getByLabelText(/Type x to confirm/)).toHaveValue("");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ConfirmDialog focus", () => {
  /** What an admin page does once the deleted row has left: it focuses its heading. */
  function Refocus() {
    useEffect(() => document.getElementById("after")?.focus(), []);
    return null;
  }

  function Opener({ fallback, moveFocus }: { fallback?: () => HTMLElement | null; moveFocus?: boolean }) {
    const [open, setOpen] = useState(false);
    const [gone, setGone] = useState(false);
    return (
      <>
        {gone ? null : <button onClick={() => setOpen(true)}>opener</button>}
        <h2 id="after" tabIndex={-1}>
          after
        </h2>
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="Sure?"
          body="Body"
          confirmLabel="Go"
          fallbackFocus={fallback}
          onConfirm={async () => {
            setGone(true);
          }}
        />
        {moveFocus && gone && !open ? <Refocus /> : null}
      </>
    );
  }

  it("gives focus back to the button that opened it", async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByRole("button", { name: "opener" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "opener" })).toHaveFocus());
  });

  it("uses the fallback when the opener is gone", async () => {
    const user = userEvent.setup();
    render(<Opener fallback={() => document.getElementById("after")} />);
    await user.click(screen.getByRole("button", { name: "opener" }));
    await user.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "after" })).toHaveFocus());
  });

  it("does not override focus the caller moved on purpose", async () => {
    const user = userEvent.setup();
    render(<Opener moveFocus fallback={() => document.body} />);
    await user.click(screen.getByRole("button", { name: "opener" }));
    await user.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "after" })).toHaveFocus();
  });
});
