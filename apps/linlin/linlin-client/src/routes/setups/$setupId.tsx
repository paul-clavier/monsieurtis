import {
    setupDescendantsQueryOptions,
    setupQueryOptions,
    tagsQueryOptions,
} from "@/api/setups";
import { SetupDetailPage } from "@/pages/setup-detail-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/setups/$setupId")({
    loader: ({ context: { queryClient }, params }) =>
        Promise.all([
            queryClient.ensureQueryData(setupQueryOptions(params.setupId)),
            // The tags are shown nested within the whole vocabulary.
            queryClient.ensureQueryData(tagsQueryOptions("all")),
            // Sub-recipes, at any depth, are written out with their
            // ingredients and method, and add up to the durations.
            queryClient.ensureQueryData(
                setupDescendantsQueryOptions(params.setupId),
            ),
        ]),
    component: SetupDetailPage,
});
