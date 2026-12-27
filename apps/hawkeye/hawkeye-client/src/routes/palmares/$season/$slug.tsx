import { TournamentPage } from "@/pages/tournament-page";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/palmares/$season/$slug")({
    component: TournamentPage,
});
