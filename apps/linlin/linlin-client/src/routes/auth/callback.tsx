import { AuthCallbackPage } from "@/pages/auth-callback-page";
import { createFileRoute } from "@tanstack/react-router";

/** Redirect target registered in Hydra for the `linlin` client. */
export const Route = createFileRoute("/auth/callback")({
    component: AuthCallbackPage,
});
