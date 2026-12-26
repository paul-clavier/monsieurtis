import spec from "@monsieurtis/linlin-interfaces/openapi.json";
import { OidcClient } from "@monsieurtis/ory-react/oidc-client";
import { signRequest, type ApiRequest } from "./api-request";

const { origin, pathname } = window.location;

/** The site's client, with this page among its addresses. */
const oidc = new OidcClient({
    issuerUrl:
        import.meta.env.VITE_OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com",
    clientId: "linlin",
    redirectUri: `${origin}/auth/callback`,
    scope: Object.keys(
        spec.components.securitySchemes.MonsieurTis.flows.authorizationCode
            .scopes,
    ).join(" "),
});

const element = (id: string) => document.getElementById(id)!;

const showGate = (problem = "") => {
    element("problem").textContent = problem;
    element("gate").hidden = false;
    element("sign-in").onclick = () => void oidc.login("/");
};

const showPlayground = async () => {
    const { SwaggerUIBundle } = await import("swagger-ui-dist");
    element("email").textContent = oidc.getUser()?.email ?? "";
    element("account").hidden = false;
    element("sign-out").onclick = () =>
        void oidc.logout().then(() => window.location.reload());

    SwaggerUIBundle({
        domNode: element("playground"),
        // The API answers on this address too: no call leaves it.
        spec: { ...spec, servers: [{ url: origin }] },
        deepLinking: true,
        tryItOutEnabled: true,
        displayOperationId: false,
        // You're signed in already.
        plugins: [
            {
                wrapComponents: {
                    authorizeBtn: () => () => null,
                    authorizeOperationBtn: () => () => null,
                },
            },
        ],
        requestInterceptor: ((request: ApiRequest) =>
            signRequest(request, origin, () => oidc.getAccessToken())) as never,
    });
};

const start = async () => {
    if (pathname === "/auth/callback") {
        try {
            window.location.replace(await oidc.handleCallback());
        } catch (error) {
            window.history.replaceState(null, "", "/");
            showGate(error instanceof Error ? error.message : String(error));
        }
        return;
    }
    // Renews the session if it has to, before saying who is signed in.
    if (await oidc.getAccessToken()) await showPlayground();
    else showGate();
};

void start();
