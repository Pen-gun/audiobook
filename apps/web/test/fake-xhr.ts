import { act } from "@testing-library/react";
import { vi } from "vitest";

/** Stands in for XMLHttpRequest, which jsdom gives no upload progress. Tests drive each request by hand. */
export class FakeXhr {
  static all: FakeXhr[] = [];
  static install(): void {
    FakeXhr.all = [];
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
  }

  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  withCredentials = false;
  status = 0;
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown;
  aborted = false;

  constructor() {
    FakeXhr.all.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }

  progress(pct: number) {
    act(() => this.upload.onprogress?.({ lengthComputable: true, loaded: pct, total: 100 }));
  }
  async finish(status = 200) {
    this.status = status;
    await act(async () => this.onload?.());
  }
  async fail() {
    await act(async () => this.onerror?.());
  }
}

/** A file that reports `size` bytes without holding them. */
export function fileOf(name: string, type: string, size = 100): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}
