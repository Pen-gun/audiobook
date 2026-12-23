import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EmptyState } from "./empty-state";
import { SectionError } from "./section-error";

describe("EmptyState", () => {
  it("renders title, body and optional action", () => {
    render(
      <EmptyState
        title="Nothing yet"
        body="Books you start will appear here."
        action={<button>Browse</button>}
      />,
    );
    expect(screen.getByText("Nothing yet")).toBeInTheDocument();
    expect(screen.getByText("Books you start will appear here.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Browse" })).toBeInTheDocument();
  });
});

describe("SectionError", () => {
  it("shows the message as an alert and retries", async () => {
    const onRetry = vi.fn();
    render(<SectionError message="Could not load" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("hides Try again without onRetry", () => {
    render(<SectionError message="Could not load" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
