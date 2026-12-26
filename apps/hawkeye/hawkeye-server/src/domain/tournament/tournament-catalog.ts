import type {
    Tournament,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

export interface TournamentAlias {
    /** The name of a source, or the id of an edition: the line is for it only. */
    sourceKey: string;
    name: string;
    label: string | null;
}

/** What a source says of an edition, or what was checked by hand. */
export interface TournamentFacts {
    category?: TournamentCategory | null;
    pointsClass?: string | null;
    sponsorName?: string | null;
    city?: string | null;
}

export interface TournamentCatalogRepository {
    findAliases: () => Promise<TournamentAlias[]>;
    findFacts: () => Promise<(TournamentFacts & { sourceId: string })[]>;
}

export type TournamentIdentity = Pick<
    Tournament,
    | "name"
    | "label"
    | "sponsorName"
    | "city"
    | "category"
    | "pointsClass"
    | "isNameReviewed"
>;

/** "Bangkok 2 CH": the second one in Bangkok this season. */
export function splitChallengerName(sourceName: string) {
    const [, city, number] =
        /^(.*?) ?(\d+|I{1,3}|IV)? CH$/.exec(sourceName) ?? [];
    return { city: city ?? sourceName, number: number ?? null };
}

const LEVELS: Record<string, TournamentCategory> = {
    G: "GRAND_SLAM",
    M: "MASTERS_1000",
    F: "ATP_FINALS",
    D: "DAVIS_CUP",
    O: "OLYMPICS",
    C: "CHALLENGER",
};

const BY_NAME: Record<string, TournamentCategory> = {
    // Once filed with the 250s and 500s.
    "ATP Finals": "ATP_FINALS",
    "Next Gen Finals": "NEXT_GEN_FINALS",
    "World Team Cup": "TEAM_EVENT",
    "ATP Cup": "TEAM_EVENT",
    "United Cup": "TEAM_EVENT",
    "Laver Cup": "TEAM_EVENT",
    Olympics: "OLYMPICS",
};

/**
 * Names and categories checked by hand. The archive spells an event in several
 * ways, and doesn't tell a 500 from a 250.
 */
export class TournamentCatalog {
    private readonly aliases: Map<string, TournamentAlias>;
    private readonly facts: Map<string, TournamentFacts>;

    constructor(
        aliases: TournamentAlias[],
        facts: (TournamentFacts & { sourceId: string })[],
    ) {
        this.aliases = new Map(aliases.map((row) => [row.sourceKey, row]));
        this.facts = new Map(facts.map((row) => [row.sourceId, row]));
    }

    /** Null when the category is unknown: the caller must not guess it. */
    identify(
        sourceId: string,
        sourceName: string,
        level: string,
        /** For an edition that nobody checked. */
        said: TournamentFacts = {},
    ): TournamentIdentity | null {
        const checked = this.facts.get(sourceId);
        const naming = this.nameOf(sourceId, sourceName.trim(), level);
        const category =
            BY_NAME[naming.name] ??
            LEVELS[level] ??
            (/^(S|\d+)$/.test(level)
                ? "ITF"
                : (checked?.category ?? said.category));
        if (!category) return null;
        return {
            ...naming,
            category,
            pointsClass: checked?.pointsClass ?? said.pointsClass ?? null,
            sponsorName: checked?.sponsorName ?? said.sponsorName ?? null,
            city: checked?.city ?? said.city ?? null,
        };
    }

    private nameOf(
        sourceId: string,
        sourceName: string,
        level: string,
    ): Pick<Tournament, "name" | "label" | "isNameReviewed"> {
        const known =
            this.aliases.get(sourceId) ?? this.aliases.get(sourceName);
        // A Challenger may share its city with an event of the main tour.
        if (known && level !== "C") {
            const { name, label } = known;
            return { name, label, isNameReviewed: true };
        }
        const davis = /^Davis Cup (.*)$/.exec(sourceName);
        if (davis) {
            return {
                name: "Davis Cup",
                label: davis[1]!,
                isNameReviewed: true,
            };
        }
        if (level === "C") {
            const { city, number } = splitChallengerName(sourceName);
            return {
                name: `${city} Challenger`,
                label: number,
                isNameReviewed: false,
            };
        }
        return { name: sourceName, label: null, isNameReviewed: false };
    }
}
