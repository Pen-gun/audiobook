import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Skeleton } from "./skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

describe("Skeleton", () => {
  it("keeps radius and motion-safe pulse as separate classes", () => {
    render(<Skeleton data-testid="s" />);
    const el = screen.getByTestId("s");
    expect(el).toHaveClass("rounded-sm");
    expect(el).toHaveClass("motion-safe:animate-pulse");
  });
});

describe("Tooltip", () => {
  it("renders without an outer provider", () => {
    expect(() =>
      render(
        <Tooltip>
          <TooltipTrigger>Hover me</TooltipTrigger>
          <TooltipContent>Hint</TooltipContent>
        </Tooltip>,
      ),
    ).not.toThrow();
    expect(screen.getByText("Hover me")).toBeInTheDocument();
  });
});
