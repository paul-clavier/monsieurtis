import { ingredientUsageQueryOptions } from "@/api/ingredients";
import { tagsQueryOptions } from "@/api/setups";
import { IngredientsPage } from "@/pages/ingredients-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/ingredients")({
    // Editing the pantry needs an account: bounce through the SSO and come back.
    beforeLoad: async ({ context: { auth }, location }) => {
        if (!auth.isAuthenticated()) await auth.login(location.href);
    },
    loader: ({ context: { queryClient } }) =>
        Promise.all([
            queryClient.ensureQueryData(ingredientUsageQueryOptions()),
            queryClient.ensureQueryData(tagsQueryOptions("all")),
        ]),
    component: IngredientsPage,
});
