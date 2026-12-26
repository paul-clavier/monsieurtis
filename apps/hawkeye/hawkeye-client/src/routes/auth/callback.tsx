import { AuthCallbackPage } from "@/pages/auth-callback-page";
import { createFileRoute } from "@tanstack/react-router";

/** Where the sign-in comes back: see `infra/identity`. */
export const Route = createFileRoute("/auth/callback")({
    component: AuthCallbackPage,
});
