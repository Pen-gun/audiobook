import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { auth } from "#src/lib/authHelper/auth";

export type ApiSession = {
    user: {
        id: string;
        email: string;
        name: string | null;
        image: string | null;
        emailVerified: boolean;
        isSuperAdmin: boolean;
        bannedAt: Date | null;
    };
};

export type AuthVariables = {
    session: ApiSession;
};

export type OptionalAuthVariables = {
    session: ApiSession | null;
};

export async function getApiSession(c: Context): Promise<ApiSession | null> {
    // Cookie cache is not enabled, so getSession reads the user fresh from the DB
    // on every request; bannedAt / isSuperAdmin are therefore never stale.
    const cookieSession = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!cookieSession?.user?.id || !cookieSession.user.email) {
        return null;
    }

    const user = cookieSession.user;
    return {
        user: {
            id: user.id,
            email: user.email,
            name: user.name ?? null,
            image: user.image ?? null,
            emailVerified: Boolean(user.emailVerified),
            isSuperAdmin: Boolean(user.isSuperAdmin),
            bannedAt: user.bannedAt ? new Date(user.bannedAt) : null,
        },
    };
}

export const authMiddleware = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const session = await getApiSession(c);
    if (!session?.user?.id) {
        return apiJson(c, { error: "Unauthorized" } as const, 401);
    }
    if (session.user.bannedAt) {
        return apiJson(c, { error: "Account banned", code: "BANNED" } as const, 403);
    }

    c.set("session", session);
    await next();
});

/** Sets `session` to the signed-in user or null; never rejects (banned users are treated as signed out). */
export const optionalAuthMiddleware = createMiddleware<{ Variables: OptionalAuthVariables }>(
    async (c, next) => {
        const session = await getApiSession(c);
        c.set("session", session && !session.user.bannedAt ? session : null);
        await next();
    },
);
