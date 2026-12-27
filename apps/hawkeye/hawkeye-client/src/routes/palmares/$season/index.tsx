import { PalmaresPage } from "@/pages/palmares-page";
import { PalmaresSearch } from "@/utils/palmares-search";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/palmares/$season/")({
    validateSearch: PalmaresSearch,
    component: Season,
});

function Season() {
    const { season } = Route.useParams();
    return <PalmaresPage year={Number(season)} search={Route.useSearch()} />;
}
