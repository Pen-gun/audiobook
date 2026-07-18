export type ApiSuccess<TData> = {
    statusCode: number;
    data: TData;
    message: string;
    success: true;
};

export type ApiFailure = {
    statusCode: number;
    data: null;
    message: string;
    success: false;
    errors: unknown[];
};

export type ApiEnvelope<TData> = ApiSuccess<TData> | ApiFailure;

export function apiErrorMessage(error: unknown, fallback: string) {
    if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
        return error.message;
    }

    if (error && typeof error === "object" && "error" in error && typeof error.error === "string") {
        return error.error;
    }

    return fallback;
}
