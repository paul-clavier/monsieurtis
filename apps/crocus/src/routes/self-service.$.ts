import { createFileRoute } from "@tanstack/react-router";

import { answerOnceEmailsAreSent } from "../server/emails";
import { oryConfig } from "../server/ory";

const forward = ({ request }: { request: Request }) =>
    answerOnceEmailsAreSent(request, {
        publicUrl: oryConfig.kratosInternalUrl,
        adminUrl: oryConfig.kratosAdminUrl,
    });

/**
 * Kratos's own API. The proxy only sends here the calls that may write an email:
 * see the Caddyfile.
 */
export const Route = createFileRoute("/self-service/$")({
    server: { handlers: { GET: forward, POST: forward } },
});
