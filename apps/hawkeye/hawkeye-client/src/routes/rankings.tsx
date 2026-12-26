import { RankingsPage } from "@/pages/rankings-page";
import { RankingSearch } from "@/utils/ranking-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/rankings")({
    validateSearch: RankingSearch,
    component: RankingsPage,
});
