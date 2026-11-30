/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** OIDC issuer (Hydra). Defaults to https://oauth.monsieurtis.com. */
    readonly VITE_OIDC_ISSUER_URL?: string;
    /** Hydra client id. Defaults to `linlin`. */
    readonly VITE_OIDC_CLIENT_ID?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
