import { tambouilleQueryOptions } from "@/api/tambouilles";
import { TambouillePage } from "@/pages/tambouille-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/commis/$tambouilleId")({
    beforeLoad: async ({ context: { auth }, location }) => {
        if (!auth.isAuthenticated()) await auth.login(location.href);
    },
    loader: ({ context: { queryClient }, params }) =>
        queryClient.ensureQueryData(
            tambouilleQueryOptions(params.tambouilleId),
        ),
    component: TambouillePage,
});
