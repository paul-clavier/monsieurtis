import { rankingQuery } from "@/api/rankings";
import { Message } from "@/blocks/components/message";
import { RankingFilters } from "@/blocks/ranking-filters";
import { RankingTable } from "@/blocks/ranking-table";
import { usePageMeta } from "@/hooks/use-page-meta";
import type { RankingSearch } from "@/utils/ranking-search";
import {
    formatDate,
    formatPoints,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import { RANKINGS_META } from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import type { Ranking } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { Button } from "@monsieurtis/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useCallback } from "react";

const route = getRouteApi("/rankings");
const PAGE = 100;
const MOST_ROWS = 500;

export const RankingsPage = () => {
    usePageMeta(RANKINGS_META);
    const search = route.useSearch();
    const navigate = route.useNavigate();
    const { data, error, isPlaceholderData, refetch } = useQuery(
        rankingQuery(search),
    );
    const change = useCallback(
        (changes: Partial<RankingSearch>) =>
            void navigate({
                search: (current) => {
                    // Other rows: back to the first ones.
                    const next = { ...current, limit: undefined, ...changes };
                    if (!next.types?.length) next.types = undefined;
                    if (!next.surfaces?.length) next.surfaces = undefined;
                    return next;
                },
                replace: true,
                resetScroll: false,
            }),
        [navigate],
    );

    return (
        <div className="flex flex-col gap-5 pt-4">
            <div>
                <h1 className="text-2xl font-semibold">Rankings</h1>
                <p className="min-h-5 text-sm text-muted-foreground">
                    {data && describe(data, search)}
                </p>
            </div>
            <RankingFilters search={search} onChange={change} />
            {error ? (
                <Message title="The ranking didn't load" detail={error.message}>
                    <Button onClick={() => void refetch()}>Try again</Button>
                </Message>
            ) : !data ? (
                <Message title="Loading…" />
            ) : data.rows.length === 0 ? (
                <Message
                    title="Nobody found"
                    detail="No player has points with these filters."
                />
            ) : (
                <div
                    className={`transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`}
                >
                    <RankingTable ranking={data} search={search} />
                    {data.rows.length < Math.min(data.total, MOST_ROWS) && (
                        <div className="flex justify-center pt-6">
                            <Button
                                variant="outline"
                                onClick={() =>
                                    change({
                                        limit: (search.limit ?? PAGE) + PAGE,
                                    })
                                }
                            >
                                Show more
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

function describe({ live, total }: Ranking, { from, to }: RankingSearch) {
    if (live) {
        return `The first 150 players: the ATP ranking of ${formatDate(live.officialDate)}, with the results since.`;
    }
    const doubled =
        from && to && from < "2009" && to >= "2009"
            ? " Points before 2009 are doubled, as the ATP did."
            : "";
    return `${formatPoints(total)} players won points between these dates.${doubled}`;
}
