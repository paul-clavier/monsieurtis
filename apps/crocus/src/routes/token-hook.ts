import { createFileRoute } from "@tanstack/react-router";

import { ketoRead, oryConfig } from "../server/ory";
import { answerTokenHook } from "../server/token-hook";

/** Called by Hydra, not by a browser: see `oauth2.token_hook` in hydra.yaml. */
export const Route = createFileRoute("/token-hook")({
    server: {
        handlers: {
            POST: ({ request }) =>
                answerTokenHook(request, {
                    keto: ketoRead,
                    secret: oryConfig.tokenHookSecret,
                }),
        },
    },
});
