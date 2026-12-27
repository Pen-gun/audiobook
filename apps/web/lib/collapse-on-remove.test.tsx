import { render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { collapseOnRemove } from "./collapse-on-remove";

let finish: () => void;
let reduced = false;

beforeEach(() => {
  reduced = false;
  const finished = new Promise<void>((resolve) => (finish = resolve));
  HTMLElement.prototype.animate = vi.fn(() => ({ finished }) as unknown as Animation);
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
});
afterEach(() => {
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  vi.unstubAllGlobals();
});

function List({ items }: { items: string[] }) {
  return (
    <StrictMode>
      {items.length ? (
        <ul>
          {items.map((item) => (
            <li key={item} id={item} ref={collapseOnRemove}>
              {item}
            </li>
          ))}
        </ul>
      ) : null}
    </StrictMode>
  );
}
const texts = () => [...document.querySelectorAll("li")].map((li) => li.textContent);
const tick = () => new Promise((resolve) => setTimeout(resolve));

it("leaves an inert copy in the removed row's place until the animation ends", async () => {
  const { rerender } = render(<List items={["a", "b", "c"]} />);
  await tick();
  expect(texts()).toEqual(["a", "b", "c"]); // StrictMode's extra ref run adds nothing

  rerender(<List items={["a", "c"]} />);
  await tick();
  expect(texts()).toEqual(["a", "b", "c"]);
  const ghost = document.querySelectorAll("li")[1]!;
  expect(ghost).toHaveAttribute("aria-hidden", "true");
  expect(ghost.inert).toBe(true);
  expect(ghost).not.toHaveAttribute("id");

  finish();
  await tick();
  expect(texts()).toEqual(["a", "c"]);
});

it("does nothing when the whole list goes", async () => {
  const { rerender } = render(<List items={["a"]} />);
  rerender(<List items={[]} />);
  await tick();
  expect(texts()).toEqual([]);
  expect(HTMLElement.prototype.animate).not.toHaveBeenCalled();
});

it("does nothing under reduced motion", async () => {
  reduced = true;
  const { rerender } = render(<List items={["a", "b"]} />);
  rerender(<List items={["a"]} />);
  await tick();
  expect(texts()).toEqual(["a"]);
});
