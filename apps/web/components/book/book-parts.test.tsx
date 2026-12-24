import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { BookRow } from "./book-row";
import { MetadataStrip } from "./metadata-strip";
import { PlayButton } from "./play-button";
import { Rating } from "./rating";
import { StatusBadge } from "./status-badge";

describe("Rating", () => {
  it("shows average and count", () => {
    render(<Rating avg={4.7} count={1204} />);
    expect(screen.getByText("4.7")).toBeInTheDocument();
    expect(screen.getByText("(1,204)")).toBeInTheDocument();
  });

  it("shows No ratings yet when count is 0", () => {
    render(<Rating avg={0} count={0} />);
    expect(screen.getByText("No ratings yet")).toBeInTheDocument();
  });
});

describe("PlayButton", () => {
  it("uses the label when paused and Pause when playing", () => {
    const { rerender } = render(
      <PlayButton size="md" playing={false} label="Play Moby-Dick" onClick={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Play Moby-Dick" })).toBeInTheDocument();
    rerender(<PlayButton size="md" playing label="Play Moby-Dick" onClick={() => {}} />);
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("calls onClick", async () => {
    const onClick = vi.fn();
    render(<PlayButton size="sm" playing={false} label="Play" onClick={onClick} />);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is busy while loading but can still be pressed, so a pending play can be cancelled", async () => {
    const onClick = vi.fn();
    render(<PlayButton size="lg" playing loading label="Play" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Pause" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector("[data-slot=spinner]")).not.toBeNull();
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("StatusBadge", () => {
  it.each([
    ["DRAFT", "Draft"],
    ["PENDING", "Pending"],
    ["PUBLISHED", "Published"],
    ["ARCHIVED", "Archived"],
  ] as const)("%s shows %s", (status, word) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(word)).toBeInTheDocument();
  });
});

describe("BookRow", () => {
  it("is a labelled section with a list and a Show all link", () => {
    render(
      <BookRow title="Continue listening" href="/library" headingId="row-1">
        <div>one</div>
      </BookRow>,
    );
    expect(screen.getByRole("region", { name: "Continue listening" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show all" })).toHaveAttribute("href", "/library");
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getByRole("list")).toHaveAttribute("role", "list");
  });

  it("omits Show all without href", () => {
    render(
      <BookRow title="Popular" headingId="row-2">
        <div>one</div>
      </BookRow>,
    );
    expect(screen.queryByRole("link", { name: "Show all" })).not.toBeInTheDocument();
  });
});

describe("MetadataStrip", () => {
  it("renders each label with its value", () => {
    render(
      <MetadataStrip
        items={[
          { label: "Narrator", value: "Mark F. Smith" },
          { label: "Length", value: "21 h 2 min" },
        ]}
      />,
    );
    expect(screen.getByText("Narrator")).toBeInTheDocument();
    expect(screen.getByText("Mark F. Smith")).toBeInTheDocument();
    expect(screen.getByText("21 h 2 min")).toBeInTheDocument();
  });
});
