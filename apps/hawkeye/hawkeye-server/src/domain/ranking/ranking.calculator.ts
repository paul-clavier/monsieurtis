import { addDays, nextMonday } from "@/utils/date";
import type {
    Round,
    Surface,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

/** A tournament a player played, or had to play, before a ranking. */
export interface RankingResult {
    tournamentId: number;
    name: string;
    label: string | null;
    surface: Surface | null;
    category: TournamentCategory;
    season: number;
    startsOn: string;
    drawSize: number | null;
    /** Start of the next edition of the Finals, once known. */
    nextStartsOn?: string | null;
    /** False for who lost in qualifying: the event isn't mandatory then. */
    isMainDraw: boolean;
    reached: Round;
    /** Null: unknown. */
    points: number | null;
}

export interface CountedResult extends RankingResult {
    isCounted: boolean;
    /** Its points are then 0 here. */
    isUnknown: boolean;
}

export interface ComputedRanking {
    total: number;
    results: CountedResult[];
}

/**
 * How many results count besides the Finals, mandatory ones included. A
 * mandatory event a player couldn't enter leaves its place to another result.
 * Found by comparing with the official rankings of 2010 to 2025.
 */
const countedResults = (date: string) =>
    date >= "2022-08-15" && date < "2025-12-29" ? 19 : 18;

/**
 * How many Masters 1000 results a better one from a later event may replace.
 */
const masters1000Swaps = (date: string) => (date >= "2023-12-01" ? 3 : 0);

/**
 * Whether each Masters 1000 has a later result of its own to replace it. This
 * one may count already: it then leaves its place to an earlier result.
 */
function haveLaterResults(
    masters: RankingResult[],
    others: RankingResult[],
): boolean {
    const lastFirst = masters.toSorted((a, b) =>
        b.startsOn.localeCompare(a.startsOn),
    );
    return lastFirst.every(
        ({ startsOn }, i) =>
            others.filter((other) => other.startsOn > startsOn).length > i,
    );
}

/** What a player did before a season. */
export interface Career {
    age: number;
    /** Since the first professional match. */
    years: number;
    matches: number;
}

/**
 * How many Masters 1000 a player may skip in a season without a 0: one for each
 * of these conditions, and all of them for who meets the three.
 */
export function masters1000Exemptions({ age, years, matches }: Career): number {
    const met = [age >= 31, years >= 12, matches >= 600];
    const count = met.filter(Boolean).length;
    return count === met.length ? Infinity : count;
}

/** Covid froze the ranking, then results of 2019 counted for up to 2 years. */
export const isFrozen = (date: string) =>
    date >= "2020-03-16" && date < "2022-08-15";

/** Days from the start of a tournament to its end, at least. */
export const EVENT_DAYS = 5;
/** For the draws of 96 players and more. */
export const LONG_EVENT_DAYS = 11;

const TUESDAY = 2;
const THURSDAY = 4;

/**
 * The Monday a tournament enters the ranking. A big one that ends midweek
 * enters the ranking of the same week, published once it is over.
 */
export function countsFrom(
    result: Pick<RankingResult, "startsOn" | "drawSize" | "category">,
): string {
    const isLong = (result.drawSize ?? 0) >= 96;
    if (["MASTERS_1000", "ATP_500"].includes(result.category)) {
        const endsOn = addDays(
            result.startsOn,
            isLong ? LONG_EVENT_DAYS : EVENT_DAYS + 1,
        );
        const weekday = new Date(endsOn).getUTCDay();
        if (weekday >= TUESDAY && weekday <= THURSDAY) {
            return addDays(endsOn, 1 - weekday);
        }
    }
    return nextMonday(
        addDays(result.startsOn, isLong ? LONG_EVENT_DAYS : EVENT_DAYS),
    );
}
/** The Monday it leaves it. */
export function countsUntil(
    result: Pick<
        RankingResult,
        "startsOn" | "drawSize" | "category" | "nextStartsOn"
    >,
): string {
    const yearLater = addDays(countsFrom(result), 52 * 7);
    if (result.category !== "ATP_FINALS" || !result.nextStartsOn) {
        return yearLater;
    }
    // The Finals leave when the next ones start, not when they end.
    const nextFinals = nextMonday(result.nextStartsOn);
    return nextFinals < yearLater ? nextFinals : yearLater;
}

export function isMandatory(
    result: Pick<RankingResult, "category" | "name" | "season" | "isMainDraw">,
): boolean {
    if (!result.isMainDraw) return false;
    // It gave no points, so its place went to another result.
    if (result.name === "Wimbledon" && result.season === 2022) return false;
    if (result.category === "GRAND_SLAM") return true;
    if (result.category !== "MASTERS_1000") return false;
    return result.season < 2009 || result.name !== "Monte Carlo";
}

/** A mandatory event, and the rank of a player when its entries closed. */
export type MandatoryEvent = Pick<
    RankingResult,
    "tournamentId" | "name" | "category" | "season" | "startsOn" | "drawSize"
> & { rank: number };

/** About the last rank that gets in without qualifying. */
function lastDirectEntry(drawSize: number | null): number {
    if ((drawSize ?? 0) >= 128) return 100;
    return (drawSize ?? 0) >= 96 ? 75 : 42;
}

/**
 * Mandatory events of a ranking that a player could enter, and didn't: each
 * takes a place, with 0 point.
 */
export function countMissed(
    results: RankingResult[],
    events: MandatoryEvent[],
    career: Career,
    date: string,
): number {
    const entered = new Set(
        results
            .filter(({ isMainDraw }) => isMainDraw)
            .map(({ tournamentId }) => tournamentId),
    );
    const skipped = events.filter(
        (event) =>
            isMandatory({ ...event, isMainDraw: true }) &&
            !entered.has(event.tournamentId) &&
            countsFrom(event) <= date &&
            date < countsUntil(event) &&
            event.rank <= lastDirectEntry(event.drawSize),
    );
    const slams = skipped.filter(
        ({ category }) => category === "GRAND_SLAM",
    ).length;
    return (
        slams +
        Math.max(0, skipped.length - slams - masters1000Exemptions(career))
    );
}

/** Points doubled in 2009, those of 2008 with them. */
const convert = (result: RankingResult, date: string) =>
    result.season < 2009 && date >= "2009-01-01"
        ? (result.points ?? 0) * 2
        : (result.points ?? 0);

/**
 * What counts in a player's ranking at a date.
 * @param missed see `countMissed`.
 */
export function computeRanking(
    results: RankingResult[],
    date: string,
    missed = 0,
): ComputedRanking {
    const current = results
        .filter(
            (result) =>
                countsFrom(result) <= date && date < countsUntil(result),
        )
        .map((result) => ({
            ...result,
            points: convert(result, date),
            isUnknown: result.points === null,
        }))
        .sort((a, b) => b.points - a.points);

    const always = current.filter(
        (result) => isMandatory(result) || result.category === "ATP_FINALS",
    );
    const mandatory = always.filter(
        (result) => result.category !== "ATP_FINALS",
    ).length;
    const others = current.filter((result) => !always.includes(result));
    const places = Math.max(0, countedResults(date) - mandatory - missed);
    const counted = new Set([...always, ...others.slice(0, places)]);

    // The worst Masters 1000 first, against the best result left out.
    const masters = always
        .filter((result) => result.category === "MASTERS_1000")
        .reverse();
    const replaced: RankingResult[] = [];
    for (const worst of masters) {
        const next = places + replaced.length;
        const better = others[next];
        if (!better || better.points <= worst.points) break;
        if (replaced.length === masters1000Swaps(date)) break;
        const available = others.slice(0, next + 1);
        if (!haveLaterResults([...replaced, worst], available)) continue;
        replaced.push(worst);
        counted.delete(worst);
        counted.add(better);
    }

    return {
        total: [...counted].reduce((sum, result) => sum + result.points, 0),
        results: current.map((result) => ({
            ...result,
            isCounted: counted.has(result),
        })),
    };
}
