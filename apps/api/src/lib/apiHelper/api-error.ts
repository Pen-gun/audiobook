class ApiError<TErrors = unknown[]> extends Error {
    statusCode: number;
    data: null;
    success: false;
    errors: TErrors;

    constructor(
        statusCode: number,
        message = "Something went wrong",
        errors = [] as TErrors,
        stack = "",
    ) {
        super(message);

        this.statusCode = statusCode;
        this.data = null;
        Object.defineProperty(this, "message", {
            value: message,
            enumerable: true,
            configurable: true,
            writable: true,
        });
        this.success = false;
        this.errors = errors;

        if (stack) {
            this.stack = stack;
        } else if ("captureStackTrace" in Error) {
            Error.captureStackTrace(this, this.constructor);
        }
    }
}

export default ApiError;
