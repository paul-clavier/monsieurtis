import { ExplorePage } from "@/pages/explore-page";
import { ExploreSearch } from "@/utils/explore-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/explore")({
    validateSearch: ExploreSearch,
    component: ExplorePage,
});
