import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormField } from "./form-field";

describe("FormField", () => {
  it("describes the control by its helper", () => {
    render(
      <FormField id="p" label="Password" helper="At least 8 characters.">
        {(control) => <input {...control} />}
      </FormField>,
    );
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAccessibleDescription("At least 8 characters.");
    expect(input).toHaveAttribute("aria-invalid", "false");
  });

  it("an error replaces the helper, with an icon, and becomes the description", () => {
    render(
      <FormField id="p" label="Password" helper="At least 8 characters." error="Use at least 8 characters.">
        {(control) => <input {...control} />}
      </FormField>,
    );
    expect(screen.queryByText("At least 8 characters.")).toBeNull();
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAccessibleDescription("Use at least 8 characters.");
    expect(input).toHaveAttribute("aria-describedby", "p-error");
    expect(input).toBeInvalid();
    expect(document.querySelector("#p-error svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("has no description without helper or error", () => {
    render(
      <FormField id="n" label="Name">
        {(control) => <input {...control} />}
      </FormField>,
    );
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-describedby");
  });
});
