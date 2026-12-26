/**
 * Server-only Ory clients. Imported exclusively from `createServerFn`
 * handlers — *never* from a component body, or admin URLs would leak into
 * the client bundle.
 *
 * URLs come from env vars, set by `infra/identity/service.tf`:
 *
 *   KRATOS_PUBLIC_URL    Kratos as the browser reaches it
 *   KRATOS_INTERNAL_URL  the same API, as this server reaches it (optional)
 *   KRATOS_ADMIN_URL     private
 *   HYDRA_ADMIN_URL      private
 *   KETO_READ_URL        private
 *   PUBLIC_AUTH_ORIGIN   Crocus as the browser reaches it
 *   TOKEN_HOOK_SECRET    what Hydra sends to `/token-hook`
 *
 * Crocus is read-only against Keto — permission changes are managed
 * declaratively in `infra/identity/variables.tf` (`user_groups`). No
 * KETO_WRITE_URL is wired here.
 */

import type { KetoCheckClient } from "@monsieurtis/ory";

const required = (name: string): string => {
    const v = process.env[name];
    if (!v) throw new Error(`Missing required env var ${name}`);
    return v;
};

export const oryConfig = {
    kratosPublicUrl: required("KRATOS_PUBLIC_URL"),
    /** Without a round trip through the internet, where there is a shorter way. */
    kratosInternalUrl:
        process.env.KRATOS_INTERNAL_URL ?? required("KRATOS_PUBLIC_URL"),
    kratosAdminUrl: required("KRATOS_ADMIN_URL"),
    hydraAdminUrl: required("HYDRA_ADMIN_URL"),
    ketoReadUrl: required("KETO_READ_URL"),
    publicAuthOrigin: required("PUBLIC_AUTH_ORIGIN"),
    tokenHookSecret: required("TOKEN_HOOK_SECRET"),
} as const;

export const ketoRead: KetoCheckClient = { readUrl: oryConfig.ketoReadUrl };
export const kratosPublic = { publicUrl: oryConfig.kratosInternalUrl };
export const kratosAdmin = { adminUrl: oryConfig.kratosAdminUrl };
export const hydraAdmin = { adminUrl: oryConfig.hydraAdminUrl };
