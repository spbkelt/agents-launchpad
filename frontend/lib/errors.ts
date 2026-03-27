/**
 * Typed API and transport errors for the fetch client and UI.
 * FastAPI bodies are parsed with Zod where it helps reuse.
 */

import { z, ZodError } from "zod";

/** HTTP error with a message safe to show the user (from FastAPI `detail` or fallback). */
export class APIError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(detail);
    this.name = "APIError";
  }
}

/** Network failure, DNS, CORS proxy, or aborted request — no HTTP response body. */
export class ApiConnectionError extends Error {
  constructor(
    message = "Cannot reach the API. Check your network and that NEXT_PUBLIC_API_URL matches the server your browser can access.",
  ) {
    super(message);
    this.name = "ApiConnectionError";
  }
}

const fastApiDetailItemSchema = z.object({ msg: z.string().optional() }).passthrough();

const fastApiErrorBodySchema = z.object({
  detail: z.union([z.string(), z.array(fastApiDetailItemSchema)]).optional(),
});

export function isAPIError(error: unknown): error is APIError {
  return error instanceof APIError;
}

export function isApiConnectionError(error: unknown): error is ApiConnectionError {
  return error instanceof ApiConnectionError;
}

/** Normalize any thrown value into a user-facing string (for form alerts). */
export function getUserFacingErrorMessage(error: unknown): string {
  if (isAPIError(error)) return error.detail;
  if (isApiConnectionError(error)) return error.message;
  if (error instanceof ZodError) return error.errors[0]?.message ?? "Invalid input.";
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong.";
}

/** Parse FastAPI JSON error body into a single display string. */
export function parseFastAPIErrorBody(body: unknown, status: number): string {
  const parsed = fastApiErrorBodySchema.safeParse(body);
  if (!parsed.success) return `Request failed (${status}).`;
  const d = parsed.data.detail;
  if (d === undefined) return `Request failed (${status}).`;
  if (typeof d === "string") return d;
  return d
    .map((item) => ("msg" in item && typeof item.msg === "string" ? item.msg : JSON.stringify(item)))
    .filter(Boolean)
    .join(", ");
}
