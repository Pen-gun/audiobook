import type { Context, TypedResponse } from "hono";
import ApiError from "#src/lib/apiHelper/api-error";

type ApiBody = Record<string, unknown>;

class ApiResponse<TData = unknown> {
    statusCode: number;
    data: TData;
    message: string;
    success: true;

    constructor(
        statusCode: number,
        data: TData,
        message = "Request successful",
    ) {
        this.statusCode = statusCode;
        this.data = data;
        this.message = message;
        this.success = true;
    }
}

type SuccessData<T> = keyof Omit<T, "success"> extends never ? null : Omit<T, "success">;

type ApiJsonResult<TBody extends ApiBody> = TBody extends { error: unknown }
    ? Response & TypedResponse<ApiError, never, "json">
    : Response & TypedResponse<ApiResponse<SuccessData<TBody>>, never, "json">;

function extractSuccessData<TBody extends ApiBody>(body: TBody) {
    const { success: _success, ...data } = body;
    return (Object.keys(data).length > 0 ? data : null) as SuccessData<TBody>;
}

function extractErrorMessage(error: unknown) {
    if (typeof error === "string") {
        return error;
    }

    if (error instanceof Error) {
        return error.message;
    }

    return "Something went wrong";
}

function isErrorBody(body: ApiBody, statusCode: number) {
    return statusCode >= 400 || body.success === false || "error" in body;
}

export function apiJson<TBody extends ApiBody>(
    c: Context,
    body: TBody,
    statusCode = 200,
): ApiJsonResult<TBody> {
    if (isErrorBody(body, statusCode)) {
        const error = body.error;
        const errors = Array.isArray(body.errors) ? body.errors : error && typeof error !== "string" ? [error] : [];
        const apiError = new ApiError(statusCode, extractErrorMessage(error), errors);
        // Machine-readable code (e.g. "BANNED", "FORBIDDEN") for clients, when given.
        const payload = typeof body.code === "string" ? Object.assign(apiError, { code: body.code }) : apiError;
        return c.json(payload, statusCode as never) as unknown as ApiJsonResult<TBody>;
    }

    return c.json(
        new ApiResponse(statusCode, extractSuccessData(body)),
        statusCode as never,
    ) as unknown as ApiJsonResult<TBody>;
}

export default ApiResponse;
