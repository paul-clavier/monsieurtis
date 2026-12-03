import { ingredientsQueryOptions } from "@/api/ingredients";
import { setupOptionsQueryOptions, tagsQueryOptions } from "@/api/setups";
import { NewSetupPage } from "@/pages/new-setup-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/setups/new")({
    // Writing needs an account: bounce through the SSO and come back here.
    beforeLoad: async ({ context: { auth }, location }) => {
        if (!auth.isAuthenticated()) await auth.login(location.href);
    },
    loader: ({ context: { queryClient } }) =>
        Promise.all([
            queryClient.ensureQueryData(setupOptionsQueryOptions("public")),
            queryClient.ensureQueryData(setupOptionsQueryOptions("private")),
            queryClient.ensureQueryData(tagsQueryOptions("all")),
            queryClient.ensureQueryData(ingredientsQueryOptions()),
        ]),
    component: NewSetupPage,
});
