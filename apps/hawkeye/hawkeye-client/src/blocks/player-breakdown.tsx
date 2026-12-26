import { playerRankingQuery } from "@/api/rankings";
import { formatDate, formatPoints, formatRound } from "@/utils/format";
import { eventColor, SURFACES, typeOf, TYPES } from "@/utils/kinds";
import type { RankingSearch } from "@/utils/ranking-search";
import type { PlayerResult } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { useQuery } from "@tanstack/react-query";

interface PlayerBreakdownProps {
    playerId: number;
    search: RankingSearch;
}

/** The points of a player, tournament by tournament. */
export const PlayerBreakdown = ({ playerId, search }: PlayerBreakdownProps) => {
    const { data, error } = useQuery(playerRankingQuery(playerId, search));
    if (error) {
        return <p className="py-3 text-destructive">{error.message}</p>;
    }
    if (!data) return <p className="py-3 text-muted-foreground">Loading…</p>;

    const { results, total, livePoints } = data;
    const counted = results.filter(({ isCounted }) => isCounted);
    const others = results.filter(({ isCounted }) => !isCounted);
    const isLive = livePoints !== null;
    const isFiltered = !!search.types?.length || !!search.surfaces?.length;
    const gap = isLive && !isFiltered ? livePoints - total : 0;
    return (
        // It scrolls: its width must not widen the table around it.
        <div className="overflow-x-auto pb-4 [contain:inline-size]">
            <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                        <th className="py-1.5 pr-4 font-normal">Tournament</th>
                        <th className="pr-4 font-normal">Type</th>
                        <th className="pr-4 font-normal">Surface</th>
                        <th className="pr-4 font-normal">Started</th>
                        <th className="pr-4 font-normal">Reached</th>
                        <th className="pr-4 text-right font-normal">Points</th>
                        {isLive && (
                            <th className="text-right font-normal">Until</th>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {counted.map((result) => (
                        <Result
                            key={result.tournamentId}
                            result={result}
                            isLive={isLive}
                            hasColor={search.by === "tournament"}
                        />
                    ))}
                </tbody>
                {others.length > 0 && (
                    <tbody className="text-muted-foreground">
                        <tr>
                            <th
                                colSpan={7}
                                scope="rowgroup"
                                className="pt-4 pb-1 text-left text-xs font-normal"
                            >
                                Not counted: the ranking only takes a player's
                                best results
                            </th>
                        </tr>
                        {others.map((result) => (
                            <Result
                                key={result.tournamentId}
                                result={result}
                                isLive={isLive}
                                hasColor={search.by === "tournament"}
                            />
                        ))}
                    </tbody>
                )}
            </table>
            {gap !== 0 && (
                <p className="pt-3 text-xs text-muted-foreground">
                    These add up to {formatPoints(total)}, and the ranking says{" "}
                    {formatPoints(livePoints!)}. Our sources lack some results,
                    and we work out which ones count.
                </p>
            )}
        </div>
    );
};

const Result = ({
    result,
    isLive,
    hasColor,
}: {
    result: PlayerResult;
    isLive: boolean;
    /** That of the tournament in the bar. */
    hasColor: boolean;
}) => (
    <tr className="border-t border-border/60">
        <td className="py-1.5 pr-4">
            <span className="flex items-baseline gap-2">
                {hasColor && (
                    <span
                        aria-hidden
                        className="size-2.5 shrink-0 rounded-[3px]"
                        style={{
                            background: eventColor({
                                tournament: result.name,
                                category: result.category,
                            }),
                        }}
                    />
                )}
                <span>
                    {result.name}
                    {result.label && (
                        <span className="text-muted-foreground">
                            {" "}
                            {result.label}
                        </span>
                    )}
                </span>
            </span>
        </td>
        <td className="pr-4 whitespace-nowrap">
            {TYPES[typeOf(result.category)].label}
        </td>
        <td className="pr-4">
            {result.surface ? SURFACES[result.surface].label : "–"}
        </td>
        <td className="pr-4 whitespace-nowrap">
            {formatDate(result.startsOn)}
        </td>
        <td className="pr-4 whitespace-nowrap">
            {formatRound(result.reached)}
        </td>
        <td className="pr-4 text-right tabular-nums">
            {result.points === null ? (
                <span title="No source gives them">?</span>
            ) : (
                formatPoints(result.points)
            )}
        </td>
        {isLive && (
            <td className="text-right whitespace-nowrap tabular-nums">
                {result.dropsOn && formatDate(result.dropsOn)}
            </td>
        )}
    </tr>
);
