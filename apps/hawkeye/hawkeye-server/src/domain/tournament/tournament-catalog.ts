import type {
    Tournament,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

/** A line of data/tournament-names.csv. */
export interface TournamentNameRow {
    /** When given, the line is for this edition only. */
    source_id: string;
    source_name: string;
    name: string;
    label: string;
}

/** A line of data/tournament-editions.csv. */
export interface TournamentEditionRow {
    source_id: string;
    category: string;
    points_class: string;
    sponsor_name: string;
    city: string;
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
    private readonly names = new Map<string, TournamentNameRow>();
    private readonly namesOfEdition = new Map<string, TournamentNameRow>();
    private readonly editions = new Map<string, TournamentEditionRow>();

    constructor(names: TournamentNameRow[], editions: TournamentEditionRow[]) {
        for (const row of names) {
            if (row.source_id) this.namesOfEdition.set(row.source_id, row);
            else this.names.set(row.source_name.trim(), row);
        }
        for (const row of editions) this.editions.set(row.source_id, row);
    }

    /** Null when the category is unknown: the caller must not guess it. */
    identify(
        sourceId: string,
        sourceName: string,
        level: string,
        /** When the source says it, for an edition we don't know. */
        sourceCategory?: string,
    ): TournamentIdentity | null {
        const edition = this.editions.get(sourceId);
        const naming = this.nameOf(sourceId, sourceName.trim(), level);
        const category =
            BY_NAME[naming.name] ??
            LEVELS[level] ??
            (/^(S|\d+)$/.test(level)
                ? "ITF"
                : edition?.category || sourceCategory);
        if (!category) return null;
        return {
            ...naming,
            category: category as TournamentCategory,
            pointsClass: edition?.points_class || null,
            sponsorName: edition?.sponsor_name || null,
            city: edition?.city || null,
        };
    }

    private nameOf(
        sourceId: string,
        sourceName: string,
        level: string,
    ): Pick<Tournament, "name" | "label" | "isNameReviewed"> {
        const known =
            this.namesOfEdition.get(sourceId) ?? this.names.get(sourceName);
        // A Challenger may share its city with an event of the main tour.
        if (known && level !== "C") {
            const label = known.label || null;
            return { name: known.name, label, isNameReviewed: true };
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
            const [, city, number] = /^(.*?) ?(\d+|I{1,3}|IV)? CH$/.exec(
                sourceName,
            ) ?? [null, sourceName, undefined];
            return {
                name: `${city} Challenger`,
                label: number ?? null,
                isNameReviewed: false,
            };
        }
        return { name: sourceName, label: null, isNameReviewed: false };
    }
}
