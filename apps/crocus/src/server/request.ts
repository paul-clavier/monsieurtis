/**
 * Tiny shim around TanStack Start's server-request helpers. Centralised here
 * so route files don't sprinkle import paths and so we can adapt to API drift
 * (the start helpers moved between minor versions) in one place.
 *
 * Server-only — do not import from a component body.
 */
import { getRequestHeader } from "@tanstack/react-start/server";

/**
 * Whether the browser sent back the cookie that Kratos sets with every flow.
 * Without it no flow can be read, and starting another one would loop forever.
 */
export const keepsCookies = (cookieHeader: string): boolean =>
    /(^|;\s*)csrf_token_/.test(cookieHeader);

export const getCookieHeader = (): string => getRequestHeader("cookie") ?? "";
