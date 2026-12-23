import type { Context, TypedResponse } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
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

// Enumerable fields of ApiError on the wire (name/stack are not serialised); code is added when the body has one.
type ApiErrorEnvelope = {
    statusCode: number;
    data: null;
    success: false;
    message: string;
    errors: unknown[];
    code?: string;
};

type ApiJsonResult<TBody extends ApiBody, S extends ContentfulStatusCode> = TBody extends { error: unknown }
    ? Response & TypedResponse<ApiErrorEnvelope, S, "json">
    : Response & TypedResponse<ApiResponse<SuccessData<TBody>>, S, "json">;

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

// Error bodies must carry an `error` key, otherwise the client types them as success.
export function apiJson<TBody extends ApiBody, S extends ContentfulStatusCode = 200>(
    c: Context,
    body: TBody,
    statusCode: S = 200 as S,
): ApiJsonResult<TBody, S> {
    if (isErrorBody(body, statusCode)) {
        const error = body.error;
        const errors = Array.isArray(body.errors) ? body.errors : error && typeof error !== "string" ? [error] : [];
        const apiError = new ApiError(statusCode, extractErrorMessage(error), errors);
        // Machine-readable code (e.g. "BANNED", "FORBIDDEN") for clients, when given.
        const payload = typeof body.code === "string" ? Object.assign(apiError, { code: body.code }) : apiError;
        return c.json(payload, statusCode as never) as unknown as ApiJsonResult<TBody, S>;
    }

    return c.json(
        new ApiResponse(statusCode, extractSuccessData(body)),
        statusCode as never,
    ) as unknown as ApiJsonResult<TBody, S>;
}

export default ApiResponse;
