import type {
    DrawMatch,
    DrawPlayer,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { Round } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { ROUNDS } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

/** A match at its place in the draw. */
export interface Slot {
    match: DrawMatch;
    /** Ids of players. */
    top: number;
    bottom: number;
}

export interface BracketRound {
    round: Round;
    /** Each two are before one of the next round. Null: a bye, or unknown. */
    slots: (Slot | null)[];
}

export interface Bracket {
    /** First round first. */
    rounds: BracketRound[];
    /** Those that lead to none of the last round: the sources have mistakes. */
    others: DrawMatch[];
}

type Feeder = { player: number; match: DrawMatch | null };

/**
 * Finds the place of each match from the end: before a match, each of its two
 * players won the one before, or had a bye. Sources number the matches from the
 * top of the draw, or from its bottom: the first seed goes to the top.
 */
export function toBracket(
    matches: DrawMatch[],
    players: Pick<DrawPlayer, "id" | "seed">[],
): Bracket {
    const order = ROUNDS.filter((round) =>
        matches.some((match) => match.round === round),
    ).toReversed();
    const [last, ...before] = order;
    if (!last) return { rounds: [], others: [] };

    const seeds = new Map(players.map(({ id, seed }) => [id, seed ?? 99]));
    const seedOf = (id: number) => seeds.get(id) ?? 99;
    const won = new Map(
        matches.map((match) => [`${match.round} ${match.winnerId}`, match]),
    );

    /** Its two players, with the match that each comes from. */
    const feedersOf = (
        { winnerId, loserId }: DrawMatch,
        round: Round | undefined,
        isInTopHalf: boolean,
    ): [Feeder, Feeder] => {
        const [a, b] = [winnerId, loserId].map((player) => ({
            player,
            match: won.get(`${round} ${player}`) ?? null,
        })) as [Feeder, Feeder];
        const isInOrder =
            a.match && b.match
                ? (a.match.no ?? 0) <= (b.match.no ?? 0)
                : a.match || b.match
                  ? // Byes are at the two ends of a draw.
                    isInTopHalf === !a.match
                  : seedOf(a.player) <= seedOf(b.player);
        return isInOrder ? [a, b] : [b, a];
    };

    let column: (DrawMatch | null)[] = matches
        .filter((match) => match.round === last)
        .toSorted((a, b) => (a.no ?? 0) - (b.no ?? 0));
    const rounds: BracketRound[] = [];
    order.forEach((round, i) => {
        const next: (DrawMatch | null)[] = [];
        const slots = column.map((match, place) => {
            if (!match) {
                next.push(null, null);
                return null;
            }
            const [top, bottom] = feedersOf(
                match,
                before[i],
                // The final is in both halves: its first seed goes up.
                place < column.length / 2,
            );
            next.push(top.match, bottom.match);
            return { match, top: top.player, bottom: bottom.player };
        });
        rounds.unshift({ round, slots });
        column = next;
    });

    const placed = new Set(
        rounds.flatMap(({ slots }) => slots.map((slot) => slot?.match.id)),
    );
    return {
        rounds: isUpsideDown(rounds, seedOf) ? rounds.map(flip) : rounds,
        others: matches.filter(({ id }) => !placed.has(id)),
    };
}

/** Whether the first seed is in the bottom half. */
function isUpsideDown(
    rounds: BracketRound[],
    seedOf: (id: number) => number,
): boolean {
    for (const { slots } of rounds) {
        const places = slots.flatMap((slot) =>
            slot ? [slot.top, slot.bottom] : [null, null],
        );
        const place = places.findIndex((id) => id !== null && seedOf(id) === 1);
        if (place >= 0) return place >= places.length / 2;
    }
    return false;
}

const flip = ({ round, slots }: BracketRound): BracketRound => ({
    round,
    slots: slots
        .toReversed()
        .map((slot) => slot && { ...slot, top: slot.bottom, bottom: slot.top }),
});

/** Players who met, directly or not: the groups of the ATP Finals. */
export function toGroups(matches: DrawMatch[]): DrawMatch[][] {
    let groups: { players: Set<number>; matches: DrawMatch[] }[] = [];
    for (const match of matches) {
        const ids = [match.winnerId, match.loserId];
        const isMet = ({ players }: (typeof groups)[number]) =>
            ids.some((id) => players.has(id));
        const met = groups.filter(isMet);
        groups = [
            ...groups.filter((group) => !isMet(group)),
            {
                players: new Set([
                    ...met.flatMap(({ players }) => [...players]),
                    ...ids,
                ]),
                matches: [...met.flatMap((group) => group.matches), match],
            },
        ];
    }
    return groups.map((group) => group.matches);
}
