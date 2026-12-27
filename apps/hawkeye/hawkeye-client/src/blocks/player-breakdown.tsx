import { playerRankingQuery } from "@/api/rankings";
import { eventColor, TYPE_IDS, typeOf, TYPES } from "@/utils/kinds";
import type { RankingSearch } from "@/utils/ranking-search";
import type { Direction, SortValue } from "@/utils/sort";
import { sortedBy } from "@/utils/sort";
import {
    formatDate,
    formatPoints,
    formatRound,
    surfaceLabel,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import type { PlayerResult } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { ROUNDS } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SortHeader } from "./components/sort-header";

interface PlayerBreakdownProps {
    playerId: number;
    search: RankingSearch;
}

interface Column {
    label: string;
    valueOf: (result: PlayerResult) => SortValue;
    /** The first click puts the best, or the last, on top. */
    first: Direction;
    isNumber?: boolean;
    /** Only the live ranking says when points leave it. */
    isLiveOnly?: boolean;
}

const COLUMNS: Column[] = [
    { label: "Tournament", valueOf: ({ name }) => name, first: "asc" },
    {
        label: "Type",
        valueOf: ({ category }) => TYPE_IDS.indexOf(typeOf(category)),
        first: "asc",
    },
    {
        label: "Surface",
        valueOf: ({ surface }) => surfaceLabel(surface),
        first: "asc",
    },
    { label: "Started", valueOf: ({ startsOn }) => startsOn, first: "desc" },
    {
        label: "Reached",
        valueOf: ({ reached }) => ROUNDS.indexOf(reached),
        first: "desc",
    },
    {
        label: "Points",
        valueOf: ({ points }) => points,
        first: "desc",
        isNumber: true,
    },
    {
        label: "Until",
        valueOf: ({ dropsOn }) => dropsOn,
        first: "asc",
        isNumber: true,
        isLiveOnly: true,
    },
];

/** The points of a player, tournament by tournament. */
export const PlayerBreakdown = ({ playerId, search }: PlayerBreakdownProps) => {
    const { data, error } = useQuery(playerRankingQuery(playerId, search));
    const [sort, setSort] = useState({
        label: "Points",
        direction: "desc" as Direction,
    });
    if (error) {
        return <p className="py-3 text-destructive">{error.message}</p>;
    }
    if (!data) return <p className="py-3 text-muted-foreground">Loading…</p>;

    const { results, total, livePoints } = data;
    const { valueOf } = COLUMNS.find(({ label }) => label === sort.label)!;
    const sorted = sortedBy(results, valueOf, sort.direction);
    const counted = sorted.filter(({ isCounted }) => isCounted);
    const others = sorted.filter(({ isCounted }) => !isCounted);
    const isLive = livePoints !== null;
    const columns = COLUMNS.filter(({ isLiveOnly }) => isLive || !isLiveOnly);
    const isFiltered = !!search.types?.length || !!search.surfaces?.length;
    const gap = isLive && !isFiltered ? livePoints - total : 0;
    return (
        // It scrolls: its width must not widen the table around it.
        <div className="overflow-x-auto pb-4 [contain:inline-size]">
            <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                    <tr>
                        {columns.map(({ label, first, isNumber }) => {
                            const isSorted = sort.label === label;
                            return (
                                <SortHeader
                                    key={label}
                                    label={label}
                                    isNumber={isNumber}
                                    className="py-1.5 pr-4 last:pr-0"
                                    direction={isSorted ? sort.direction : null}
                                    onSort={() =>
                                        setSort({
                                            label,
                                            direction: !isSorted
                                                ? first
                                                : sort.direction === "asc"
                                                  ? "desc"
                                                  : "asc",
                                        })
                                    }
                                />
                            );
                        })}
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
        <td className="pr-4">{surfaceLabel(result.surface)}</td>
        <td className="pr-4 whitespace-nowrap">
            {formatDate(result.startsOn)}
        </td>
        <td className="pr-4 whitespace-nowrap">
            {formatRound(result.reached)}
        </td>
        <td className={`text-right tabular-nums ${isLive ? "pr-4" : ""}`}>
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
