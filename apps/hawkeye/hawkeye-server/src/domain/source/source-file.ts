import { addDays, daysBetween } from "@/utils/date";

/** The first season with rankings by the points of today's kind. */
export const FIRST_SEASON = 2000;

export type Slam = "ausopen" | "frenchopen" | "wimbledon" | "usopen";
export const SLAM_NAMES: Record<Slam, string> = {
    ausopen: "Australian Open",
    frenchopen: "Roland Garros",
    wimbledon: "Wimbledon",
    usopen: "US Open",
};
export const SLAMS = Object.keys(SLAM_NAMES) as Slam[];
/** What the point by point files of the Slams cover, with a few holes. */
export const SLAM_POINT_SEASONS = { first: 2011, last: 2024 };

/** The archive stopped in June 2026: from there, two other sources go on. */
export const ARCHIVE_LAST_SEASON = 2026;
/** Before June too: names of players, and the qualifying of Roland Garros. */
const FIRST_RECENT_MONTH = "2026-01";
const FIRST_RECENT_WEEK = { season: 2026, week: 23 };

export interface SourceFile {
    /** Where it is kept, under the source's name. */
    key: string;
    source:
        | "sackmann-archive"
        | "match-charting"
        | "tennismylife"
        | "espn-scores"
        | "espn-rankings"
        | "wikipedia";
    path: string;
    /** Its source doesn't have all of these. */
    isOptional?: boolean;
    /** Changes during the season: fetched again by each import. */
    isLive?: boolean;
    /** May get smaller without being broken: what is being played now. */
    canShrink?: boolean;
    /** Anyone can break it for a while: the copy we have is then better. */
    isWiki?: boolean;
}

type Options = Pick<
    SourceFile,
    "isOptional" | "isLive" | "canShrink" | "isWiki"
>;

const file = (
    source: SourceFile["source"],
    path: string,
    options: Options = {},
): SourceFile => ({ key: `${source}/${path}`, source, path, ...options });

export const playersFile = file("sackmann-archive", "atp/atp_players.csv", {
    isLive: true,
});

export const rankingFiles = [
    file("sackmann-archive", "atp/atp_rankings_00s.csv"),
    file("sackmann-archive", "atp/atp_rankings_10s.csv"),
    file("sackmann-archive", "atp/atp_rankings_20s.csv", { isLive: true }),
    file("sackmann-archive", "atp/atp_rankings_current.csv", { isLive: true }),
];

export const matchFiles = (season: number, currentSeason: number) =>
    ["", "qual_chall_", "futures_"].map((kind) =>
        file("sackmann-archive", `atp/atp_matches_${kind}${season}.csv`, {
            isLive: season >= currentSeason,
            // The archive stops in June 2026.
            isOptional: season > ARCHIVE_LAST_SEASON,
        }),
    );

export const slamPointFiles = (season: number, slam: Slam) => ({
    matches: file(
        "sackmann-archive",
        `slam_pointbypoint/${season}-${slam}-matches.csv`,
        { isOptional: true },
    ),
    points: file(
        "sackmann-archive",
        `slam_pointbypoint/${season}-${slam}-points.csv`,
        { isOptional: true },
    ),
});

export const chartingMatchesFile = file(
    "match-charting",
    "charting-m-matches.csv",
    { isLive: true },
);
export const chartingPointFiles = [
    file("match-charting", "charting-m-points-to-2009.csv", { isLive: true }),
    file("match-charting", "charting-m-points-2010s.csv", { isLive: true }),
    file("match-charting", "charting-m-points-2020s.csv", { isLive: true }),
];

/** Who is who, with the ids of the ATP. */
export const atpPlayersFile = file("tennismylife", "ATP_Database.csv", {
    isLive: true,
});

/** Main draws of the ATP Tour and of Challengers, those being played too. */
export function recentMatchFiles(
    season: number,
    currentSeason: number,
): SourceFile[] {
    if (season < ARCHIVE_LAST_SEASON) return [];
    // The last events of a season may still come a while after it.
    const isLive = season >= currentSeason - 1;
    const files = [
        file("tennismylife", `${season}.csv`, { isLive, isOptional: true }),
        file("tennismylife", `${season}_challenger.csv`, {
            isLive,
            isOptional: true,
        }),
    ];
    if (season < currentSeason) return files;
    const options = { isLive, isOptional: true, canShrink: true };
    return [
        ...files,
        file("tennismylife", "ongoing_tourneys.csv", options),
        file("tennismylife", "ch_ongoing_tourney.csv", options),
    ];
}

/** The only source for the class of a Challenger, so for its points. */
export function challengerCalendarFile(
    season: number,
    currentSeason: number,
): SourceFile | null {
    if (season < ARCHIVE_LAST_SEASON) return null;
    return {
        key: `wikipedia/challengers-${season}.txt`,
        source: "wikipedia",
        path: `index.php?title=${season}_ATP_Challenger_Tour&action=raw`,
        isOptional: true,
        isLive: season >= currentSeason - 1,
        isWiki: true,
    };
}

/** Scores of the ATP Tour by month: the only source for qualifying. */
export function scoreboardFiles(season: number, today: string): SourceFile[] {
    const files: SourceFile[] = [];
    const thisMonth = today.slice(0, 7);
    for (let i = 0; i <= 12; i++) {
        // From December: the first events of a season start before it.
        const date = new Date(Date.UTC(season, i - 1, 1));
        const month = date.toISOString().slice(0, 7);
        if (month < FIRST_RECENT_MONTH || month > thisMonth) continue;
        const end = new Date(Date.UTC(season, i, 0));
        const [first, last] = [date, end].map((day) =>
            day.toISOString().slice(0, 10).replaceAll("-", ""),
        );
        files.push({
            key: `espn/scoreboard-${month}.json`,
            source: "espn-scores",
            path: `scoreboard?limit=1000&dates=${first}-${last}`,
            // An event goes on after its month.
            isLive: daysBetween(end.toISOString().slice(0, 10), today) < 30,
            canShrink: true,
        });
    }
    return files;
}

/** The first 150 of the ranking, by week. Weeks without a ranking are missing. */
export function weeklyRankingFiles(
    season: number,
    today: string,
): SourceFile[] {
    const files: SourceFile[] = [];
    for (let week = 1; week <= 53; week++) {
        const isBefore =
            season < FIRST_RECENT_WEEK.season ||
            (season === FIRST_RECENT_WEEK.season &&
                week < FIRST_RECENT_WEEK.week);
        const startsOn = addDays(`${season}-01-01`, (week - 1) * 7);
        if (isBefore || startsOn > today) continue;
        files.push({
            key: `espn/rankings-${season}-${week}.json`,
            source: "espn-rankings",
            path: `seasons/${season}/types/2/weeks/${week}/rankings/1`,
            isOptional: true,
            isLive: daysBetween(startsOn, today) < 21,
            canShrink: true,
        });
    }
    return files;
}

export function allSourceFiles(
    from: number,
    to: number,
    today: string,
): SourceFile[] {
    const currentSeason = Number(today.slice(0, 4));
    const files = [playersFile, atpPlayersFile, ...rankingFiles];
    for (let season = from; season <= to; season++) {
        files.push(
            ...matchFiles(season, currentSeason),
            ...recentMatchFiles(season, currentSeason),
            ...[challengerCalendarFile(season, currentSeason)].filter(
                (file) => file !== null,
            ),
            ...scoreboardFiles(season, today),
            ...weeklyRankingFiles(season, today),
        );
    }
    return files;
}

export function pointSourceFiles(from: number, to: number): SourceFile[] {
    const files = [chartingMatchesFile, ...chartingPointFiles];
    const { first, last } = SLAM_POINT_SEASONS;
    for (
        let season = Math.max(from, first);
        season <= Math.min(to, last);
        season++
    ) {
        for (const slam of SLAMS) {
            const { matches, points } = slamPointFiles(season, slam);
            files.push(matches, points);
        }
    }
    return files;
}
