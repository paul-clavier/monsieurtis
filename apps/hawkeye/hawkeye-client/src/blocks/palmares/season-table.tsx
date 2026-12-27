import {
    CATEGORY_LABELS,
    formatDate,
    formatPoints,
    nameOf,
    surfaceLabel,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    Finalist,
    PalmaresTournamentWithFinal,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { TEAM_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, ChevronRightIcon } from "lucide-react";
import { Fragment } from "react";
import { LoadedDraw } from "./draw";

interface SeasonTableProps {
    tournaments: PalmaresTournamentWithFinal[];
    /** The slug of the one whose draw is open. */
    open: string | undefined;
    onOpen: (slug: string | undefined) => void;
}

const COLUMNS = 8;

/** A line for each tournament, and its draw under it. */
export const SeasonTable = ({
    tournaments,
    open,
    onOpen,
}: SeasonTableProps) => (
    <table className="w-full text-sm">
        <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
                <th className="hidden py-2 pr-4 font-normal sm:table-cell">
                    Date
                </th>
                <th className="py-2 pr-4 font-normal">Tournament</th>
                <th className="hidden pr-4 font-normal md:table-cell">Level</th>
                <th className="hidden pr-4 font-normal lg:table-cell">
                    Surface
                </th>
                <th className="hidden pr-4 font-normal sm:table-cell">
                    Winner
                </th>
                <th className="pr-4 text-right font-normal max-sm:pr-0">
                    Points
                </th>
                <th className="hidden pr-4 font-normal sm:table-cell">
                    Finalist
                </th>
                <th className="hidden font-normal md:table-cell">Score</th>
            </tr>
        </thead>
        <tbody>
            {tournaments.map((tournament) => {
                const { id, slug, season, final } = tournament;
                const isOpen = open === slug;
                const toggle = () => onOpen(isOpen ? undefined : slug);
                return (
                    <Fragment key={id}>
                        <tr
                            className="cursor-pointer border-b border-border/60 hover:bg-muted/50"
                            onClick={toggle}
                        >
                            <td className="hidden pr-4 whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">
                                {formatDay(tournament.startsOn)}
                            </td>
                            <td className="py-2 pr-4">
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
                                        <span className="font-medium">
                                            {tournament.name}
                                        </span>
                                        {tournament.label && (
                                            <span className="text-muted-foreground">
                                                {" "}
                                                {tournament.label}
                                            </span>
                                        )}
                                        <span className="block text-xs text-muted-foreground sm:hidden">
                                            {formatDay(tournament.startsOn)}
                                            {final &&
                                                ` · ${nameOf(final.winner)} beat ${nameOf(final.loser)} ${final.score ?? ""}`}
                                        </span>
                                    </span>
                                </button>
                            </td>
                            <td className="hidden pr-4 whitespace-nowrap md:table-cell">
                                {CATEGORY_LABELS[tournament.category]}
                            </td>
                            <td className="hidden pr-4 lg:table-cell">
                                {surfaceLabel(tournament.surface)}
                            </td>
                            <td className="hidden pr-4 sm:table-cell">
                                {final ? (
                                    <Name player={final.winner} />
                                ) : (
                                    <span className="text-muted-foreground">
                                        {TEAM_CATEGORIES.includes(
                                            tournament.category,
                                        )
                                            ? "Played by teams"
                                            : "No final yet"}
                                    </span>
                                )}
                            </td>
                            <td className="pr-4 text-right font-medium tabular-nums max-sm:pr-0">
                                {final && <PointsWon player={final.winner} />}
                            </td>
                            <td className="hidden pr-4 text-muted-foreground sm:table-cell">
                                {final && (
                                    <>
                                        <Name player={final.loser} />{" "}
                                        <span className="text-xs whitespace-nowrap tabular-nums">
                                            <PointsWon player={final.loser} />{" "}
                                            pts
                                        </span>
                                    </>
                                )}
                            </td>
                            <td className="hidden whitespace-nowrap tabular-nums md:table-cell">
                                {final?.score}
                            </td>
                        </tr>
                        {isOpen && (
                            <tr className="border-b">
                                <td colSpan={COLUMNS}>
                                    {/* It scrolls: its width must not widen the table around it. */}
                                    <div className="flex flex-col gap-3 pt-2 pb-5 [contain:inline-size]">
                                        <Link
                                            to="/palmares/$season/$slug"
                                            params={{
                                                season: String(season),
                                                slug,
                                            }}
                                            className="flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                                        >
                                            {tournament.sponsorName ??
                                                tournament.name}{" "}
                                            {season}, on its own page
                                            <ArrowUpRightIcon className="size-3" />
                                        </Link>
                                        <LoadedDraw
                                            season={season}
                                            slug={slug}
                                        />
                                    </div>
                                </td>
                            </tr>
                        )}
                    </Fragment>
                );
            })}
        </tbody>
    </table>
);

/** The year is that of the page. */
const formatDay = (date: string) => formatDate(date).replace(/ \d{4}$/, "");

const Name = ({ player }: { player: Finalist }) => (
    <>
        {nameOf(player)}{" "}
        <span className="text-xs text-muted-foreground">{player.country}</span>
    </>
);

export const PointsWon = ({ player }: { player: Finalist }) =>
    player.points === null ? (
        <span title="No source gives them">?</span>
    ) : (
        formatPoints(player.points)
    );
