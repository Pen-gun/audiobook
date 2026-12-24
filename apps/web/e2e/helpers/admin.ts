import { expect, type APIRequestContext, type Browser, type Locator, type Page, type PlaywrightWorkerArgs } from "@playwright/test";
import { API_URL } from "../../lib/env";
import { authFile, signInAs, waitOutRateLimit, type Credentials } from "./auth";
import { hydrated } from "./hydration";

/**
 * The admin specs work on a real development database. Everything they make has a name that starts with "e2e ",
 * each spec with a prefix of its own ("e2e list …"), and removes it again through these helpers, which refuse to
 * touch anything else. Role and ban changes go on a throwaway account, never on a shared fixture.
 */
const E2E = /^e2e /;
function mustBeOurs(name: string) {
  if (!E2E.test(name)) throw new Error(`Refusing to touch "${name}": e2e records start with "e2e "`);
}

/** Requests as the super admin, with the Origin header the API checks. Dispose it afterwards. */
export function adminApi(playwright: PlaywrightWorkerArgs["playwright"], baseURL: string): Promise<APIRequestContext> {
  return playwright.request.newContext({
    storageState: authFile("admin"),
    extraHTTPHeaders: { Origin: new URL(baseURL).origin },
  });
}

type Method = "get" | "post" | "put" | "patch" | "delete";
/** Calls the API and returns the envelope's data. Any answer but a 2xx fails. */
async function call<T>(api: APIRequestContext, method: Method, path: string, data?: unknown): Promise<T> {
  const res = await api[method](`${API_URL}/api/${path}`, data === undefined ? undefined : { data });
  if (!res.ok()) throw new Error(`${method} ${path}: ${res.status()} ${await res.text()}`);
  return res.status() === 204 ? (undefined as T) : (await res.json()).data;
}

type Book = { id: string; title: string; status: string; coverUrl: string | null; chapters: { id: string; title: string }[] };

export const getBook = async (api: APIRequestContext, id: string) =>
  (await call<{ book: Book }>(api, "get", `admin/books/${id}`)).book;

export async function createBook(
  api: APIRequestContext,
  title: string,
  { chapters = [], authorName = "E2E Author", ...rest }: { chapters?: string[]; authorName?: string; accessLevel?: string } = {},
): Promise<Book> {
  mustBeOurs(title);
  const { book } = await call<{ book: Book }>(api, "post", "admin/books", { title, authorName, language: "en", ...rest });
  for (const chapter of chapters) await addChapter(api, book.id, chapter);
  return getBook(api, book.id);
}

export const addChapter = (api: APIRequestContext, bookId: string, title: string) =>
  call(api, "post", `admin/books/${bookId}/chapters`, {
    title,
    durationSec: 60,
    externalAudioUrl: "https://example.com/e2e.mp3",
  });

export const setBookStatus = (api: APIRequestContext, id: string, status: string) =>
  call(api, "post", `admin/books/${id}/status`, { status });

/** Every book whose title starts with `prefix`. */
export async function booksNamed(api: APIRequestContext, prefix: string): Promise<Book[]> {
  mustBeOurs(prefix);
  const { items } = await call<{ items: Book[] }>(api, "get", `admin/books?limit=50&q=${encodeURIComponent(prefix.trim())}`);
  return items.filter((b) => b.title.startsWith(prefix));
}

/** Deletes every book whose title starts with `prefix`, whatever its status. */
export async function removeBooks(api: APIRequestContext, prefix: string) {
  for (const book of await booksNamed(api, prefix)) {
    if (book.status !== "ARCHIVED") await setBookStatus(api, book.id, "ARCHIVED");
    await call(api, "delete", `admin/books/${book.id}`);
  }
}

type Named = { id: string; name: string };
export const listGenres = async (api: APIRequestContext) =>
  (await call<{ genres: (Named & { bookCount: number })[] }>(api, "get", "genres?all=1")).genres;

export async function removeGenres(api: APIRequestContext, prefix: string) {
  mustBeOurs(prefix);
  for (const g of await listGenres(api)) if (g.name.startsWith(prefix)) await call(api, "delete", `genres/${g.id}`);
}

type Role = Named & { key: string; permissionKeys: string[] };
export const listRoles = async (api: APIRequestContext) => (await call<{ roles: Role[] }>(api, "get", "admin/roles")).roles;

export async function createRole(api: APIRequestContext, name: string, permissionKeys: string[]): Promise<Role> {
  mustBeOurs(name);
  return (await call<{ role: Role }>(api, "post", "admin/roles", { name, permissionKeys })).role;
}

export async function removeRoles(api: APIRequestContext, prefix: string) {
  mustBeOurs(prefix);
  for (const r of await listRoles(api)) if (r.name.startsWith(prefix)) await call(api, "delete", `admin/roles/${r.id}`);
}

export type Throwaway = Named & { email: string; credentials: Credentials };
const THROWAWAY = /^e2e\+throwaway-[a-z-]+@e2e\.test$/;

async function findUser(api: APIRequestContext, email: string) {
  const { items } = await call<{ items: (Named & { email: string })[] }>(
    api,
    "get",
    `admin/users?q=${encodeURIComponent(email)}`,
  );
  return items.find((u) => u.email === email);
}

/**
 * An account for role and ban changes, one per spec. The API cannot delete users, so the same account is used
 * again on the next run instead of leaving a new one behind each time.
 */
export async function throwawayUser(
  playwright: PlaywrightWorkerArgs["playwright"],
  api: APIRequestContext,
  baseURL: string,
  spec: string,
): Promise<Throwaway> {
  const credentials = { email: `e2e+throwaway-${spec}@e2e.test`, password: "throwaway-e2e-123" };
  const name = `Throwaway ${spec}`;
  let user = await findUser(api, credentials.email);
  if (!user) {
    const visitor = await playwright.request.newContext({ extraHTTPHeaders: { Origin: new URL(baseURL).origin } });
    try {
      for (let attempt = 0; ; attempt++) {
        const res = await visitor.post(`${API_URL}/api/auth/sign-up/email`, { data: { name, ...credentials } });
        if (attempt < 4 && (await waitOutRateLimit(res))) continue;
        expect(res.ok(), await res.text()).toBe(true);
        break;
      }
    } finally {
      await visitor.dispose();
    }
    user = (await findUser(api, credentials.email))!;
  }
  const throwaway = { id: user.id, name: user.name, email: credentials.email, credentials };
  await resetThrowaway(api, throwaway);
  return throwaway;
}

/** Gives a throwaway the listener role plus `extra` roles, by id. */
export async function setRoles(api: APIRequestContext, user: Throwaway, extra: string[] = []) {
  if (!THROWAWAY.test(user.email)) throw new Error(`Refusing to change ${user.email}: not a throwaway account`);
  const listener = (await listRoles(api)).find((r) => r.key === "listener")!;
  await call(api, "put", `admin/users/${user.id}/roles`, { roleIds: [listener.id, ...extra] });
}

export async function ban(api: APIRequestContext, user: Throwaway) {
  if (!THROWAWAY.test(user.email)) throw new Error(`Refusing to ban ${user.email}: not a throwaway account`);
  await call(api, "post", `admin/users/${user.id}/ban`);
}

/** Back to a plain, unbanned listener. */
export async function resetThrowaway(api: APIRequestContext, user: Throwaway) {
  await setRoles(api, user);
  await call(api, "post", `admin/users/${user.id}/unban`);
}

/** A page of its own, signed in as `user`. Close its context afterwards. */
export async function pageAs(browser: Browser, baseURL: string, user: Credentials): Promise<Page> {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  await signInAs(context.request, user, baseURL);
  return context.newPage();
}

export const main = (page: Page) => page.getByRole("main");
export const toast = (page: Page, text: string | RegExp) => page.locator("[data-sonner-toast]", { hasText: text });

/** Opens an admin page and waits for its heading and its controls. */
export async function openAdmin(page: Page, path: string, heading: string | RegExp, theme?: "light" | "dark") {
  if (theme) await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
  await page.goto(path);
  const h1 = main(page).getByRole("heading", { level: 1, name: heading });
  await expect(h1).toBeVisible();
  if (theme) await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark)/);
  await hydrated(h1);
}

/** Lets dialogs, menus and toasts finish sliding and fading, so axe measures final colours. */
export const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );

export async function expectNoSidewaysScroll(page: Page, widths: number[]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${width}px` })
      .toBeLessThanOrEqual(width);
  }
}

/** Asserts that `inner` lies inside `outer`, to the pixel. */
export async function expectInside(inner: Locator, outer: Locator) {
  const [i, o] = [(await inner.boundingBox())!, (await outer.boundingBox())!];
  expect(i.x).toBeGreaterThanOrEqual(o.x);
  expect(i.y).toBeGreaterThanOrEqual(o.y);
  expect(i.x + i.width).toBeLessThanOrEqual(o.x + o.width);
  expect(i.y + i.height).toBeLessThanOrEqual(o.y + o.height);
}
