import { legendOf, partsOf } from "@/utils/kinds";
import type { RankingSearch } from "@/utils/ranking-search";
import { formatPoints } from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    Ranking,
    RankingRow,
} from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { TooltipProvider } from "@monsieurtis/ui/components/tooltip";
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { PointsBar } from "./components/points-bar";
import { PlayerBreakdown } from "./player-breakdown";

interface RankingTableProps {
    ranking: Ranking;
    search: RankingSearch;
}

export const RankingTable = ({ ranking, search }: RankingTableProps) => {
    const [openId, setOpenId] = useState<number | null>(null);
    const isFiltered = !!search.types?.length || !!search.surfaces?.length;
    const isLive = ranking.live !== null;
    const { by = "type" } = search;
    const rows = ranking.rows.map((row) => ({
        row,
        parts: partsOf(row.splits, by),
    }));
    const max = Math.max(
        1,
        ...ranking.rows.map(({ splits }) =>
            splits.reduce((sum, { points }) => sum + points, 0),
        ),
    );
    return (
        <TooltipProvider>
            {/* For the others, the filters are the legend. */}
            {by === "tournament" && (
                <ul
                    aria-label="Colours"
                    className="flex flex-wrap gap-x-4 gap-y-1.5 pb-4 text-xs"
                >
                    {legendOf(
                        rows.map(({ parts }) => parts),
                        by,
                    ).map(({ id, label, color }) => (
                        <li key={id} className="flex items-center gap-1.5">
                            <span
                                aria-hidden
                                className="size-2.5 rounded-[3px]"
                                style={{ background: color }}
                            />
                            {label}
                        </li>
                    ))}
                </ul>
            )}
            <table className="w-full text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                        <th className="w-14 py-2 pr-2 font-normal">Rank</th>
                        <th className="font-normal">Player</th>
                        {isLive && isFiltered && (
                            <th className="w-16 text-right font-normal">ATP</th>
                        )}
                        <th className="w-20 text-right font-normal">Points</th>
                        <th className="hidden w-[42%] pl-6 font-normal md:table-cell">
                            Where they come from
                        </th>
                        <th className="hidden w-16 text-right font-normal sm:table-cell">
                            Events
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ row, parts }) => {
                        const { id, firstName, lastName, country } = row.player;
                        const isOpen = openId === id;
                        const toggle = () => setOpenId(isOpen ? null : id);
                        return (
                            <Fragment key={id}>
                                <tr
                                    className="cursor-pointer border-b border-border/60 hover:bg-muted/50"
                                    onClick={toggle}
                                >
                                    <td className="py-1.5 tabular-nums">
                                        <span className="inline-flex items-center gap-1">
                                            {row.rank}
                                            {isLive && !isFiltered && (
                                                <Move row={row} />
                                            )}
                                        </span>
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            aria-expanded={isOpen}
                                            className="flex cursor-pointer items-center gap-1.5 text-left"
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                toggle();
                                            }}
                                        >
                                            <ChevronRightIcon
                                                className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`}
                                            />
                                            <span>
                                                {firstName}{" "}
                                                <span className="font-medium">
                                                    {lastName}
                                                </span>{" "}
                                                <span className="text-xs text-muted-foreground">
                                                    {country}
                                                </span>
                                            </span>
                                        </button>
                                        <div className="md:hidden">
                                            <PointsBar
                                                parts={parts}
                                                max={max}
                                            />
                                        </div>
                                    </td>
                                    {isLive && isFiltered && (
                                        <td className="text-right text-muted-foreground tabular-nums">
                                            {row.officialRank}
                                        </td>
                                    )}
                                    <td className="text-right font-medium tabular-nums">
                                        {formatPoints(row.points)}
                                    </td>
                                    <td className="hidden pl-6 md:table-cell">
                                        <PointsBar parts={parts} max={max} />
                                    </td>
                                    <td className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                                        {row.unknown > 0 && (
                                            <span
                                                title={`No source gives the points of ${row.unknown} of them`}
                                            >
                                                *
                                            </span>
                                        )}
                                        {row.tournaments}
                                    </td>
                                </tr>
                                {isOpen && (
                                    <tr className="border-b">
                                        <td />
                                        <td colSpan={5}>
                                            <PlayerBreakdown
                                                playerId={id}
                                                search={search}
                                            />
                                        </td>
                                    </tr>
                                )}
                            </Fragment>
                        );
                    })}
                </tbody>
            </table>
        </TooltipProvider>
    );
};

/** Places won or lost since the last official ranking. */
const Move = ({ row }: { row: RankingRow }) => {
    const places = row.officialRank! - row.rank;
    if (places === 0) return null;
    const Icon = places > 0 ? ArrowUpIcon : ArrowDownIcon;
    return (
        <span
            className="inline-flex items-center text-xs text-muted-foreground"
            title={`Officially ${row.officialRank}`}
        >
            <Icon className="size-3" aria-label={places > 0 ? "Up" : "Down"} />
            {Math.abs(places)}
        </span>
    );
};
