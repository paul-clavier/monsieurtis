import { setupQueryOptions, tagsQueryOptions } from "@/api/setups";
import { SetupDetailPage } from "@/pages/setup-detail-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/setups/$setupId")({
    loader: async ({ context: { queryClient }, params }) => {
        const [setup] = await Promise.all([
            queryClient.ensureQueryData(setupQueryOptions(params.setupId)),
            // The tags are shown nested within the whole vocabulary.
            queryClient.ensureQueryData(tagsQueryOptions("all")),
        ]);
        // Sub-recipes are written out with their ingredients and method.
        await Promise.all(
            setup.blocks.flatMap((block) =>
                block.kind === "setup"
                    ? [
                          queryClient.ensureQueryData(
                              setupQueryOptions(block.subSetupId),
                          ),
                      ]
                    : [],
            ),
        );
    },
    component: SetupDetailPage,
});
