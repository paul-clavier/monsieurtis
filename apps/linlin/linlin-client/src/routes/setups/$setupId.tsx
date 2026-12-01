import { setupQueryOptions, tagsQueryOptions } from "@/api/setups";
import { SetupDetailPage } from "@/pages/setup-detail-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/setups/$setupId")({
    loader: ({ context: { queryClient }, params }) =>
        Promise.all([
            queryClient.ensureQueryData(setupQueryOptions(params.setupId)),
            // The tags are shown nested within the whole vocabulary.
            queryClient.ensureQueryData(tagsQueryOptions("all")),
        ]),
    component: SetupDetailPage,
});
