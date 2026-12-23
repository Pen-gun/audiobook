import { render, screen } from "@testing-library/react";
import { Plus } from "lucide-react";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button loading", () => {
  it("keeps the label in the layout (invisible) and adds a centred spinner", () => {
    const { container } = render(<Button loading>Resend email</Button>);
    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    const label = screen.getByText("Resend email");
    expect(label).toBeInTheDocument();
    expect(label).toHaveClass("invisible");
    const spinner = container.querySelector("[data-slot=spinner]");
    expect(spinner).not.toBeNull();
    expect(spinner).toHaveClass("absolute");
  });

  it("keeps a leading icon in the layout while loading", () => {
    const { container } = render(
      <Button loading>
        <Plus data-testid="lead" />
        Add
      </Button>,
    );
    const lead = screen.getByTestId("lead");
    expect(lead.closest(".invisible")).not.toBeNull();
    expect(container.querySelectorAll("[data-slot=spinner]")).toHaveLength(1);
  });

  it("icon buttons keep their behaviour: the spinner sits in flow, no invisible wrapper", () => {
    const { container } = render(
      <Button loading size="icon-md" aria-label="Add">
        <Plus />
      </Button>,
    );
    expect(container.querySelector(".invisible")).toBeNull();
    const spinner = container.querySelector("[data-slot=spinner]");
    expect(spinner).not.toBeNull();
    expect(spinner).not.toHaveClass("absolute");
  });

  it("renders plain children when not loading", () => {
    const { container } = render(<Button>Save</Button>);
    expect(container.querySelector("[data-slot=spinner]")).toBeNull();
    expect(screen.getByText("Save")).not.toHaveClass("invisible");
  });
});
