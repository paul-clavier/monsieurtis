import { ApiError } from "@/api/http";
import { drawQuery } from "@/api/palmares";
import { Message } from "@/blocks/components/message";
import { Draw } from "@/blocks/palmares/draw";
import { PointsWon } from "@/blocks/palmares/season-table";
import { usePageMeta } from "@/hooks/use-page-meta";
import { nameOf } from "@monsieurtis/hawkeye-interfaces/domain/format";
import {
    describeFinal,
    describeTournament,
    tournamentMeta,
    tournamentName,
} from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import type { PalmaresTournamentWithDraw } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { Button } from "@monsieurtis/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { NotFoundPage } from "./not-found-page";

const route = getRouteApi("/palmares/$season/$slug");

export const TournamentPage = () => {
    const { season, slug } = route.useParams();
    const { data, error, refetch } = useQuery(drawQuery(Number(season), slug));
    usePageMeta(data && tournamentMeta(data));

    if (error instanceof ApiError && error.status < 500) {
        return <NotFoundPage />;
    }
    if (error) {
        return (
            <Message title="The draw didn't load" detail={error.message}>
                <Button onClick={() => void refetch()}>Try again</Button>
            </Message>
        );
    }
    if (!data) return <Message title="Loading…" />;
    const { final, editions } = data;
    return (
        <div className="flex flex-col gap-6 pt-4">
            <div>
                <Link
                    to="/palmares/$season"
                    params={{ season }}
                    className="text-sm text-muted-foreground hover:text-foreground"
                >
                    Palmares {season}
                </Link>
                <h1 className="text-2xl font-semibold">
                    {tournamentName(data)} {season}
                </h1>
                <p className="text-sm text-muted-foreground">
                    {describeTournament(data)}
                </p>
                {final && <p className="pt-2">{describeFinal(final)}</p>}
            </div>
            <Draw tournament={data} />
            {editions.length > 1 && <Editions tournament={data} />}
        </div>
    );
};

const Editions = ({
    tournament,
}: {
    tournament: PalmaresTournamentWithDraw;
}) => (
    <section>
        <h2 className="pb-2 font-semibold">
            {tournamentName({ ...tournament, label: null })} by year
        </h2>
        <table className="w-full max-w-3xl text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                    <th className="py-2 pr-4 font-normal">Season</th>
                    <th className="pr-4 font-normal">Winner</th>
                    <th className="pr-4 text-right font-normal">Points</th>
                    <th className="pr-4 font-normal">Finalist</th>
                    <th className="hidden font-normal sm:table-cell">Score</th>
                </tr>
            </thead>
            <tbody>
                {tournament.editions.map(
                    ({ id, season, slug, label, final }) => (
                        <tr key={id} className="border-b border-border/60">
                            <td className="py-1.5 pr-4 whitespace-nowrap tabular-nums">
                                <Link
                                    to="/palmares/$season/$slug"
                                    params={{ season: String(season), slug }}
                                    className="underline underline-offset-2 aria-[current=page]:font-medium aria-[current=page]:no-underline"
                                >
                                    {season}
                                    {label && ` ${label}`}
                                </Link>
                            </td>
                            <td className="pr-4">
                                {final && nameOf(final.winner)}
                            </td>
                            <td className="pr-4 text-right tabular-nums">
                                {final && <PointsWon player={final.winner} />}
                            </td>
                            <td className="pr-4 text-muted-foreground">
                                {final && nameOf(final.loser)}
                            </td>
                            <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">
                                {final?.score}
                            </td>
                        </tr>
                    ),
                )}
            </tbody>
        </table>
    </section>
);
