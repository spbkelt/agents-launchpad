/**
 * Safe post-auth redirects — Zod validates `from` (open-redirect hardening).
 */

import { z } from "zod";

export const DEFAULT_AUTH_REDIRECT = "/dashboard";

const internalRedirectPathSchema = z
  .string()
  .refine((p) => p.startsWith("/") && !p.startsWith("//"), { message: "invalid redirect" });

/** Returns a path suitable for `router.replace` after login. */
export function getSafeInternalRedirectPath(candidate: string | null): string {
  if (!candidate) return DEFAULT_AUTH_REDIRECT;
  const r = internalRedirectPathSchema.safeParse(candidate);
  return r.success ? r.data : DEFAULT_AUTH_REDIRECT;
}

/** Full URL to the login page, with optional `from` for post-auth return (client-only). */
export function getLoginRedirectUrl(): string {
  if (typeof window === "undefined") return "/login";
  const path = `${window.location.pathname}${window.location.search}`;
  if (path === "/login" || path.startsWith("/login?")) return "/login";
  return `/login?from=${encodeURIComponent(path)}`;
}

/** Full navigation to login while preserving the current location for return after sign-in. */
export function navigateToLoginPreservingReturn(): void {
  if (typeof window === "undefined") return;
  window.location.assign(getLoginRedirectUrl());
}
