/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** OIDC issuer (Hydra). Defaults to https://oauth.monsieurtis.com. */
    readonly VITE_OIDC_ISSUER_URL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
