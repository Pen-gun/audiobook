import { zValidator } from "@hono/zod-validator";
import { apiJson } from "#src/lib/apiHelper/api-response";

export const apiZValidator = ((target: Parameters<typeof zValidator>[0], schema: Parameters<typeof zValidator>[1]) =>
    zValidator(target, schema, (result: Parameters<NonNullable<Parameters<typeof zValidator>[2]>>[0], c) => {
        if (!result.success) {
            return apiJson(c, { success: false, error: result.error } as const, 400);
        }

        return undefined;
    })) as typeof zValidator;
