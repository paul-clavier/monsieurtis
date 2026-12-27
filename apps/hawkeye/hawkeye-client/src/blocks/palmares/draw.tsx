import { drawQuery } from "@/api/palmares";
import { toBracket, toGroups } from "@/utils/bracket";
import { formatRound } from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    DrawMatch,
    DrawPlayer,
    PalmaresTournamentWithDraw,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { TEAM_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { Round } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { ROUNDS } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { Button } from "@monsieurtis/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { BracketView, Points } from "./bracket-view";
import { MatchCard } from "./match-card";

interface LoadedDrawProps {
    season: number;
    slug: string;
}

/** Under the line of a tournament, once it is open. */
export const LoadedDraw = ({ season, slug }: LoadedDrawProps) => {
    const { data, error, refetch } = useQuery(drawQuery(season, slug));
    if (error) {
        return (
            <p className="flex items-center gap-3 py-3 text-destructive">
                {error.message}
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void refetch()}
                >
                    Try again
                </Button>
            </p>
        );
    }
    if (!data) return <p className="py-3 text-muted-foreground">Loading…</p>;
    return <Draw tournament={data} />;
};

const isQualifying = ({ round }: DrawMatch) => /^Q\d$/.test(round);
/** They are not on the way to the final. */
const ASIDE: Round[] = ["RR", "BR"];

/** All the matches of a tournament. */
export const Draw = ({
    tournament,
}: {
    tournament: PalmaresTournamentWithDraw;
}) => {
    const { matches, players, stages, category } = tournament;
    const isTeam = TEAM_CATEGORIES.includes(category);
    const { playerById, main, qualifying, groups, bronze } = useMemo(() => {
        const ofRound = (round: Round) =>
            matches.filter((match) => match.round === round);
        return {
            playerById: new Map(players.map((player) => [player.id, player])),
            main: toBracket(
                matches.filter(
                    (match) =>
                        !isQualifying(match) && !ASIDE.includes(match.round),
                ),
                players,
            ),
            qualifying: toBracket(matches.filter(isQualifying), players),
            groups: toGroups(ofRound("RR")),
            bronze: ofRound("BR"),
        };
    }, [matches, players]);

    if (matches.length === 0) {
        return (
            <p className="py-3 text-muted-foreground">
                No match has been played yet.
            </p>
        );
    }
    if (isTeam) {
        return (
            <div>
                <p className="pb-4 text-muted-foreground">
                    Men's singles only: the data has no doubles, so it can't
                    tell which country won.
                </p>
                {ROUNDS.toReversed()
                    .filter((round) =>
                        matches.some((match) => match.round === round),
                    )
                    .map((round) => (
                        <Matches
                            key={round}
                            // Every match of a tie has this round, in the Davis Cup.
                            title={
                                category === "DAVIS_CUP"
                                    ? "Singles"
                                    : formatRound(round)
                            }
                            matches={matches.filter(
                                (match) => match.round === round,
                            )}
                            playerById={playerById}
                            hasCountry
                        />
                    ))}
            </div>
        );
    }
    return (
        <div className="flex flex-col gap-5">
            {main.rounds.length > 0 && (
                <BracketView
                    bracket={main}
                    playerById={playerById}
                    stages={stages}
                />
            )}
            {groups.map((group, i) => (
                <Matches
                    key={i}
                    title={groups.length > 1 ? `Group ${i + 1}` : "Group stage"}
                    matches={group}
                    playerById={playerById}
                />
            ))}
            {bronze.length > 0 && (
                <Matches
                    title={
                        <>
                            {formatRound("BR")}
                            <Points stages={stages} round="BR" />
                        </>
                    }
                    matches={bronze}
                    playerById={playerById}
                />
            )}
            {main.others.length > 0 && (
                <Matches
                    title="Matches that the sources place nowhere in the draw"
                    matches={main.others}
                    playerById={playerById}
                />
            )}
            {qualifying.rounds.length > 0 && (
                <details>
                    <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                        Qualifying
                    </summary>
                    <div className="pt-3">
                        <BracketView
                            bracket={qualifying}
                            playerById={playerById}
                            stages={stages}
                        />
                    </div>
                </details>
            )}
        </div>
    );
};

interface MatchesProps {
    title: ReactNode;
    matches: DrawMatch[];
    playerById: Map<number, DrawPlayer>;
    hasCountry?: boolean;
}

const Matches = ({ title, matches, playerById, hasCountry }: MatchesProps) => (
    <section className="pb-3">
        <h3 className="pb-2 text-xs text-muted-foreground">{title}</h3>
        <ul className="flex flex-wrap gap-2">
            {matches.map((match) => (
                <li key={match.id}>
                    <MatchCard
                        match={match}
                        playerById={playerById}
                        hasCountry={hasCountry}
                    />
                </li>
            ))}
        </ul>
    </section>
);
