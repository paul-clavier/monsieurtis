import { tagUsageQueryOptions } from "@/api/setups";
import { TagsPage } from "@/pages/tags-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/tags")({
    // Managing tags needs an account: bounce through the SSO and come back.
    beforeLoad: async ({ context: { auth }, location }) => {
        if (!auth.isAuthenticated()) await auth.login(location.href);
    },
    loader: ({ context: { queryClient } }) =>
        queryClient.ensureQueryData(tagUsageQueryOptions()),
    component: TagsPage,
});
