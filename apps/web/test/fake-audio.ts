import { act } from "@testing-library/react";
import { vi } from "vitest";

/** Stands in for `new Audio()`: jsdom cannot load or play media. */
export class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  static install(): void {
    FakeAudio.all = [];
    vi.stubGlobal("Audio", FakeAudio);
  }
  /** The ones that would be heard now. */
  static playing(): FakeAudio[] {
    return FakeAudio.all.filter((a) => !a.paused);
  }

  src = "";
  preload = "";
  paused = true;
  duration = NaN;

  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  async play() {
    this.paused = false;
  }
  pause() {
    this.paused = true;
  }
  load() {}
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  emit(type: string) {
    act(() => void this.dispatchEvent(new Event(type)));
  }
}
