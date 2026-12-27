import {
    formatRecord,
    nameOf,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    DrawMatch,
    DrawPlayer,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";

interface MatchCardProps {
    match: DrawMatch;
    /** The ids of its two players, as the draw has them. */
    sides?: [number, number];
    playerById: Map<number, DrawPlayer>;
    /** For teams: the country tells more than the seed. */
    hasCountry?: boolean;
}

/** What replaces a score, or ends it. */
const ENDINGS: Partial<Record<DrawMatch["ending"], string>> = {
    RETIRED: "ret.",
    WALKOVER: "w/o",
    DEFAULTED: "def.",
    ABANDONED: "aban.",
};

export const MatchCard = ({
    match,
    sides = [match.winnerId, match.loserId],
    playerById,
    hasCountry,
}: MatchCardProps) => {
    const { winnerId, score, minutes, sets, ending } = match;
    const detail = [score, minutes && formatRecord(minutes, "minutes")].filter(
        Boolean,
    );
    return (
        <div
            className="w-52 rounded-md border bg-background text-xs"
            title={detail.join(", ")}
        >
            {sides.map((id) => {
                const player = playerById.get(id);
                const isWinner = id === winnerId;
                const mark = hasCountry
                    ? player?.country
                    : (player?.seed ?? player?.entryType);
                return (
                    <div
                        key={id}
                        className={`flex h-5.5 items-center gap-1.5 px-2 ${isWinner ? "font-medium" : "text-muted-foreground"}`}
                    >
                        <span
                            className="min-w-0 flex-1 truncate"
                            title={player && nameOf(player)}
                        >
                            {player ? shortName(player) : "?"}
                            {mark && (
                                <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                                    {mark}
                                </span>
                            )}
                        </span>
                        {!isWinner && ENDINGS[ending] && (
                            <span className="text-[10px]">
                                {ENDINGS[ending]}
                            </span>
                        )}
                        <span className="flex gap-1.5 tabular-nums">
                            {sets.map((set, i) => (
                                <span key={i}>
                                    {isWinner
                                        ? set.winnerGames
                                        : set.loserGames}
                                    {set.tieBreakLoserPoints !== null &&
                                        set.winnerGames > set.loserGames !==
                                            isWinner && (
                                            <sup className="text-[8px]">
                                                {set.tieBreakLoserPoints}
                                            </sup>
                                        )}
                                </span>
                            ))}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

const shortName = ({ firstName, lastName }: DrawPlayer) =>
    firstName ? `${firstName[0]}. ${lastName}` : lastName;
