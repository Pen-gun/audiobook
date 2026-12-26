import { randomUUID } from "node:crypto";
import type { Book, Chapter, User } from "#generated/prisma/client";
import { auth } from "#src/lib/authHelper/auth";
import { prisma } from "#src/lib/prisma-helper";

type RoleKey = "listener" | "moderator" | "author";

export async function createUser(
  opts: {
    email?: string;
    verified?: boolean;
    superAdmin?: boolean;
    roles?: RoleKey[];
    banned?: boolean;
  } = {},
): Promise<{ user: User; cookie: string }> {
  const email = opts.email ?? `user-${randomUUID()}@example.test`;
  const password = "correct-password-1";
  const signUp = await auth.api.signUpEmail({
    body: { email, password, name: "Test User" },
    asResponse: true,
  });
  if (!signUp.ok) throw new Error(`sign-up failed: ${signUp.status} ${await signUp.text()}`);
  // Sign-up starts no session (autoSignIn is off), so sign in for the cookie.
  const res = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  if (!res.ok) throw new Error(`sign-in failed: ${res.status} ${await res.text()}`);

  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

  let user = await prisma.user.findUniqueOrThrow({ where: { email } });
  user = await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerified: opts.verified ?? true,
      isSuperAdmin: opts.superAdmin ?? false,
      bannedAt: opts.banned ? new Date() : null,
    },
  });

  if (opts.roles?.length) {
    const roles = await prisma.role.findMany({ where: { key: { in: opts.roles } } });
    await prisma.userRole.createMany({
      data: roles.map((r) => ({ userId: user.id, roleId: r.id })),
      skipDuplicates: true,
    });
  }
  return { user, cookie };
}

export async function createBook(
  opts: Partial<Book> & { chapters?: number; ownerId?: string } = {},
): Promise<Book & { chapters: Chapter[] }> {
  const { chapters: chapterCount = 2, ownerId, ...rest } = opts;
  const owner = ownerId ?? (await createUser()).user.id;
  const id = rest.id ?? randomUUID();
  const book = await prisma.book.create({
    data: {
      title: "Test Book",
      authorName: "Test Author",
      status: "PUBLISHED",
      accessLevel: "FREE",
      ...(rest as object),
      id,
      slug: rest.slug ?? `book-${randomUUID().slice(0, 8)}`,
      ownerId: owner,
      totalDurationSec: rest.totalDurationSec ?? chapterCount * 600,
      chapters: {
        create: Array.from({ length: chapterCount }, (_, i) => ({
          title: `Chapter ${i + 1}`,
          order: i + 1,
          durationSec: 600,
          audioKey: `audio/${id}/${i + 1}.mp3`,
        })),
      },
    },
    include: { chapters: { orderBy: { order: "asc" } } },
  });
  return book;
}
