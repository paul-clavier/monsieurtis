import type { ImportIssue } from "@/domain/import-run/import-run.repository";
import { parseCompactDate } from "@/utils/date";
import { toKey } from "@/utils/text";
import type { Player } from "@monsieurtis/hawkeye-interfaces/domain/player.entity";
import type { RankedPlayer } from "./player.repository";

type Row = Record<string, string>;

/** Players that aren't in the archive start here: its ids are far below. */
const FIRST_NEW_ID = 10_000_000;

/**
 * Finds our players among those of other sources. Those of the ATP come with a
 * name and a birth date, those of ESPN with a name only: they are looked up
 * among the first ones.
 */
export class PlayerDirectory {
    private readonly byName = new Map<string, RankedPlayer[]>();
    private readonly byBirth = new Map<string, RankedPlayer[]>();
    private readonly profiles = new Map<string, Row>();
    private readonly found = new Map<string, number>();
    private readonly atpIdsByName = new Map<string, Set<string>>();
    private readonly created = new Map<number, Player>();

    /**
     * @param profiles lines of the players file of the ATP.
     * @param matches lines of recent matches, with ids of the ATP.
     */
    constructor(players: RankedPlayer[], profiles: Row[], matches: Row[]) {
        for (const player of players) {
            const name = `${player.firstName} ${player.lastName}`;
            for (const key of keysOf(name)) add(this.byName, key, player);
            if (player.bornOn) add(this.byBirth, player.bornOn, player);
        }
        for (const profile of profiles) this.profiles.set(profile.id!, profile);
        for (const row of matches) {
            this.register(row, "winner");
            this.register(row, "loser");
        }
    }

    /** Players found nowhere in ours, to be added. */
    get newPlayers(): Player[] {
        return [...this.created.values()];
    }

    byAtpId(atpId: string): number | null {
        return this.found.get(atpId) ?? null;
    }

    /** Null when nobody, or more than one, has this name. */
    byRecentName(name: string): number | null {
        const words = name.split(" ");
        // "Joel Josef Schwaerzler" is "Joel Schwaerzler" elsewhere.
        return (
            this.byExactName(name) ??
            (words.length > 2
                ? this.byExactName(`${words[0]} ${words.at(-1)}`)
                : null)
        );
    }

    private byExactName(name: string): number | null {
        const ids = new Set<number>();
        for (const key of keysOf(name)) {
            for (const atpId of this.atpIdsByName.get(key) ?? []) {
                ids.add(this.found.get(atpId)!);
            }
        }
        if (ids.size === 1) return [...ids][0]!;
        if (ids.size > 1) return null;
        return this.findByName([name], null, null)?.id ?? null;
    }

    private register(row: Row, side: "winner" | "loser") {
        const atpId = row[`${side}_id`]!;
        const name = row[`${side}_name`]!;
        for (const key of keysOf(name)) {
            const ids = this.atpIdsByName.get(key);
            if (ids) ids.add(atpId);
            else this.atpIdsByName.set(key, new Set([atpId]));
        }
        if (this.found.has(atpId)) return;

        const profile = this.profiles.get(atpId);
        const bornOn = parseCompactDate(profile?.birthdate);
        const country = row[`${side}_ioc`] || null;
        const names = [name, profile?.atpname].filter((x) => x !== undefined);
        const player =
            this.findByName(names, bornOn, country) ??
            this.findByBirth(name, bornOn);
        if (player) {
            this.found.set(atpId, player.id);
            return;
        }
        const id = toNewId(atpId);
        const [firstName = "", ...lastName] = name.split(" ");
        this.found.set(atpId, id);
        this.created.set(id, {
            id,
            firstName,
            lastName: lastName.join(" "),
            hand: /^[RLA]$/.test(row[`${side}_hand`]!)
                ? row[`${side}_hand`]!
                : null,
            bornOn,
            country: country?.length === 3 ? country : null,
            heightCm: Number(row[`${side}_ht`]) || null,
        });
    }

    private findByName(
        names: string[],
        bornOn: string | null,
        country: string | null,
    ): RankedPlayer | null {
        const namesakes = new Set(
            names.flatMap(keysOf).flatMap((key) => this.byName.get(key) ?? []),
        );
        const candidates = [...namesakes].filter(
            (player) => !bornOn || !player.bornOn || player.bornOn === bornOn,
        );
        if (candidates.length > 0) return mostRanked(candidates);
        // Sources disagree on a few birth dates.
        const [only, other] = [...namesakes];
        return only && !other && only.country === country ? only : null;
    }

    private findByBirth(
        name: string,
        bornOn: string | null,
    ): RankedPlayer | null {
        if (!bornOn) return null;
        const words = new Set(toKey(name).split(" "));
        const candidates = (this.byBirth.get(bornOn) ?? []).filter((player) =>
            toKey(`${player.firstName} ${player.lastName}`)
                .split(" ")
                .some((word) => word.length > 1 && words.has(word)),
        );
        return mostRanked(candidates);
    }
}

/**
 * The archive holds some players twice, with one of the two never ranked. Null
 * when they may be two people.
 */
function mostRanked(candidates: RankedPlayer[]): RankedPlayer | null {
    const [first, second] = candidates.toSorted(
        (a, b) => b.weeksRanked - a.weeksRanked || a.id - b.id,
    );
    if (!first || first.weeksRanked !== second?.weeksRanked) {
        return first ?? null;
    }
    return first.bornOn && first.bornOn === second.bornOn ? first : null;
}

/** "CD85", or "800671248" for those the ATP has no page of. */
function toNewId(atpId: string): number {
    const isNumber = /^\d{5,}$/.test(atpId);
    return FIRST_NEW_ID + Number.parseInt(atpId, isNumber ? 10 : 36);
}

/**
 * "Zhang Zhizhen" and "Zhizhen Zhang", "O'Connell" and "Oconnell",
 * "Schwaerzler" and "Schwärzler".
 */
function keysOf(name: string): string[] {
    const words = toKey(name).split(" ");
    const inOrder = words.join("");
    const sorted = words.toSorted().join(" ");
    return [...new Set([inOrder, sorted, inOrder.replace(/([aou])e/g, "$1")])];
}

function add<Key, Value>(map: Map<Key, Value[]>, key: Key, value: Value) {
    const values = map.get(key);
    if (!values) map.set(key, [value]);
    else if (!values.includes(value)) values.push(value);
}

/** To look at by hand: one we have may only be spelled another way. */
export const newPlayerIssues = (directory: PlayerDirectory): ImportIssue[] =>
    directory.newPlayers.map(({ id, firstName, lastName }) => ({
        kind: "new-player",
        key: String(id),
        detail: `${firstName} ${lastName}`,
    }));
