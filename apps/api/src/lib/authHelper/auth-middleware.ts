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
    };
};

export type AuthVariables = {
    session: ApiSession;
};

export async function getApiSession(c: Context): Promise<ApiSession | null> {
    const cookieSession = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!cookieSession?.user?.id || !cookieSession.user.email) {
        return null;
    }

    return {
        user: {
            id: cookieSession.user.id,
            email: cookieSession.user.email,
            name: cookieSession.user.name ?? null,
            image: cookieSession.user.image ?? null,
        },
    };
}

export const authMiddleware = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
    const session = await getApiSession(c);
    if (!session?.user?.id) {
        return apiJson(c, { error: "Unauthorized" } as const, 401);
    }

    c.set("session", session);
    await next();
});
