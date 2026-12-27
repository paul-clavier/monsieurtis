import type { Bracket } from "@/utils/bracket";
import {
    formatPoints,
    formatRound,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    DrawPlayer,
    PalmaresTournamentWithDraw,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { Round } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { useState } from "react";
import { MatchCard } from "./match-card";

interface BracketViewProps {
    bracket: Bracket;
    playerById: Map<number, DrawPlayer>;
    stages: PalmaresTournamentWithDraw["stages"];
}

/** A column for each round, and a line from each match to the next one. */
export const BracketView = ({
    bracket,
    playerById,
    stages,
}: BracketViewProps) => {
    const [from, setFrom] = useState<Round | null>(null);
    const { rounds } = bracket;
    const first = Math.max(
        0,
        rounds.findIndex(({ round }) => round === from),
    );
    const shown = rounds.slice(first);
    return (
        <div className="flex flex-col gap-3">
            {rounds.length > 3 && (
                <div
                    role="group"
                    aria-label="Show the draw from"
                    className="flex flex-wrap items-center gap-1.5"
                >
                    {rounds.slice(0, -1).map(({ round }, i) => (
                        <button
                            key={round}
                            type="button"
                            className="chip"
                            aria-pressed={i === first}
                            onClick={() => setFrom(round)}
                        >
                            {i === 0
                                ? "Full draw"
                                : `From ${formatRound(round).toLowerCase()}`}
                        </button>
                    ))}
                </div>
            )}
            <div className="flex overflow-x-auto pb-3">
                {shown.map(({ round, slots }, i) => (
                    <section
                        key={round}
                        aria-label={formatRound(round)}
                        className="flex shrink-0 flex-col"
                    >
                        <h3 className="pb-2 pl-3 text-xs text-muted-foreground">
                            {formatRound(round)}
                            <Points stages={stages} round={round} />
                        </h3>
                        <ol className="flex flex-1 flex-col">
                            {slots.map((slot, place) => (
                                <li
                                    key={place}
                                    className="relative flex min-h-13 flex-1 items-center px-3"
                                >
                                    {slot && (
                                        <>
                                            {i > 0 && (
                                                <Line className="left-0 w-3 border-t" />
                                            )}
                                            {i < shown.length - 1 && (
                                                <>
                                                    <Line className="right-0 w-3 border-t" />
                                                    <span
                                                        aria-hidden
                                                        className={`absolute right-0 h-1/2 border-r ${place % 2 === 0 ? "top-1/2" : "bottom-1/2"}`}
                                                    />
                                                </>
                                            )}
                                            <MatchCard
                                                match={slot.match}
                                                sides={[slot.top, slot.bottom]}
                                                playerById={playerById}
                                            />
                                        </>
                                    )}
                                </li>
                            ))}
                        </ol>
                    </section>
                ))}
            </div>
        </div>
    );
};

const Line = ({ className }: { className: string }) => (
    <span aria-hidden className={`absolute top-1/2 ${className}`} />
);

/** For who stops at this round. */
export const Points = ({
    stages,
    round,
}: Pick<BracketViewProps, "stages"> & { round: Round }) => {
    const points = stages.find((stage) => stage.round === round)?.points;
    if (points === null || points === undefined) return null;
    return ` · ${formatPoints(points)} pts`;
};
