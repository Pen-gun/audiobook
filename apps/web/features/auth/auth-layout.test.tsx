import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AuthLayout from "@/app/(auth)/layout";

describe("(auth) layout", () => {
  it("puts the wordmark in a banner landmark and the page in main, so no content sits outside a landmark", () => {
    render(
      <AuthLayout>
        <p>page</p>
      </AuthLayout>,
    );
    expect(screen.getByRole("banner")).toContainElement(screen.getByRole("link", { name: "Earmark" }));
    expect(screen.getByRole("main")).toHaveTextContent("page");
  });
});
