import type { OAuthClient } from "#shared/types";

interface Settings {
    MAIN_VITE_GOOGLE_CLIENT_ID?: string;
    MAIN_VITE_GOOGLE_CLIENT_SECRET?: string;
}

/** From `.env.local`, when Kuma is built. The server is built without it. */
const settings: Settings = (import.meta as { env?: Settings }).env ?? {};

/**
 * Kuma's own registration at Google: with it, connecting is only signing in.
 * It is a "Desktop app" client, whose secret Google doesn't treat as one: it
 * ships in the app, and PKCE is what protects a sign-in.
 */
export const KUMA_AT_GOOGLE: OAuthClient | null =
    settings.MAIN_VITE_GOOGLE_CLIENT_ID
        ? {
              id: settings.MAIN_VITE_GOOGLE_CLIENT_ID,
              secret: settings.MAIN_VITE_GOOGLE_CLIENT_SECRET,
          }
        : null;
