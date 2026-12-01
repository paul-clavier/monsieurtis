import { setupOptionsQueryOptions } from "@/api/setups";
import { tambouilleQueryOptions } from "@/api/tambouilles";
import { EditTambouillePage } from "@/pages/edit-tambouille-page";
import { createFileRoute } from "@tanstack/react-router";

// `$tambouilleId_`: not nested in the cook-up page, which has no <Outlet />.
export const Route = createFileRoute("/commis/$tambouilleId_/edit")({
    beforeLoad: async ({ context: { auth }, location }) => {
        if (!auth.isAuthenticated()) await auth.login(location.href);
    },
    loader: ({ context: { queryClient }, params }) =>
        Promise.all([
            queryClient.ensureQueryData(
                tambouilleQueryOptions(params.tambouilleId),
            ),
            queryClient.ensureQueryData(setupOptionsQueryOptions("public")),
            queryClient.ensureQueryData(setupOptionsQueryOptions("private")),
        ]),
    component: EditTambouillePage,
});
