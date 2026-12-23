import { HttpResponse } from "msw";

export const API = "http://localhost:3000/api";

export function ok<T>(data: T, status = 200) {
  return HttpResponse.json(
    { statusCode: status, data, message: "Request successful", success: true },
    { status },
  );
}

export function fail(status: number, message: string, code?: string) {
  return HttpResponse.json(
    { statusCode: status, data: null, success: false, message, errors: [], code },
    { status },
  );
}
