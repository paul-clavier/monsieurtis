import { ingredientsQueryOptions } from "@/api/ingredients";
import {
    setupOptionsQueryOptions,
    setupQueryOptions,
    tagsQueryOptions,
} from "@/api/setups";
import { EditSetupPage } from "@/pages/edit-setup-page";
import { createFileRoute } from "@tanstack/react-router";

// `$setupId_`: not nested in the setup page, which has no <Outlet />.
export const Route = createFileRoute("/setups/$setupId_/edit")({
    // Editing needs an account: bounce through the SSO and come back here.
    beforeLoad: async ({ context: { auth }, location }) => {
        if (!auth.isAuthenticated()) await auth.login(location.href);
    },
    loader: ({ context: { queryClient }, params }) =>
        Promise.all([
            queryClient.ensureQueryData(setupQueryOptions(params.setupId)),
            queryClient.ensureQueryData(setupOptionsQueryOptions("public")),
            queryClient.ensureQueryData(setupOptionsQueryOptions("private")),
            queryClient.ensureQueryData(tagsQueryOptions("all")),
            queryClient.ensureQueryData(ingredientsQueryOptions()),
        ]),
    component: EditSetupPage,
});
