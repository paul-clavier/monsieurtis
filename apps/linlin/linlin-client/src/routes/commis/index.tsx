import { setupOptionsQueryOptions } from "@/api/setups";
import { tambouillesQueryOptions } from "@/api/tambouilles";
import { CommisPage } from "@/pages/commis-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/commis/")({
    // Cook-ups are personal: bounce through the SSO and come back.
    beforeLoad: async ({ context: { auth }, location }) => {
        if (!auth.isAuthenticated()) await auth.login(location.href);
    },
    loader: ({ context: { queryClient } }) =>
        Promise.all([
            queryClient.ensureQueryData(tambouillesQueryOptions()),
            queryClient.ensureQueryData(setupOptionsQueryOptions("public")),
            queryClient.ensureQueryData(setupOptionsQueryOptions("private")),
        ]),
    component: CommisPage,
});
