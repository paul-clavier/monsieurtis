import { PalmaresPage } from "@/pages/palmares-page";
import { PalmaresSearch } from "@/utils/palmares-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/palmares/")({
    validateSearch: PalmaresSearch,
    component: LastSeason,
});

function LastSeason() {
    return <PalmaresPage year={null} search={Route.useSearch()} />;
}
