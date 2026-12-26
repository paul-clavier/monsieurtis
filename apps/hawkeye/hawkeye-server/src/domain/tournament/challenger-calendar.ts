import { daysBetween, parseCompactDate } from "@/utils/date";
import { toKey } from "@/utils/text";
import { splitChallengerName } from "./tournament-catalog";

/** A Challenger, as Wikipedia's calendar of the season announces it. */
export interface CalendarEvent {
    /** The day its week starts. */
    week: string;
    sponsorName: string;
    city: string;
    /** Points of the winner: "125". */
    pointsClass: string;
    /** All it is called, to find it from another source. */
    names: string[];
    /** Once played: "valentin royer". */
    champion: string | null;
}

const MONTHS = [
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
    ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
].flat();
const MONTH = `(?:${MONTHS.join("|")})[a-z]*`;
/** A cell with a date, or the class of an event. */
const TOKEN = new RegExp(
    `\\|\\s*(?:(?<month>${MONTH})\\s+(?<day>\\d{1,2})|(?<dayFirst>\\d{1,2})\\s+(?<monthLast>${MONTH}))\\s*(?=\\||\\n|\\{|<)|\\bChallenger (?<class>\\d{2,3})\\b(?=\\s*(?:–|-|\\n|<|\\|))`,
    "g",
);
/** Longest cell before the class of its event. */
const CELL_LENGTH = 600;

/** Reads the page as its editors write it: the tables of each month. */
export function parseChallengerCalendar(
    page: string,
    season: number,
): CalendarEvent[] {
    const events: CalendarEvent[] = [];
    let week: string | null = null;
    for (const token of page.matchAll(TOKEN)) {
        const { groups = {}, index } = token;
        if (!groups.class) {
            const month = (groups.month ?? groups.monthLast)!.slice(0, 3);
            const day = Number(groups.day ?? groups.dayFirst);
            week = new Date(Date.UTC(season, MONTHS.indexOf(month), day))
                .toISOString()
                .slice(0, 10);
            // The first week may start in December.
            if (events.length === 0 && month === "Dec") {
                week = `${season - 1}${week.slice(4)}`;
            }
            continue;
        }
        const before = page.slice(Math.max(0, index - CELL_LENGTH), index);
        // Its week comes first, in the same line, with notes that have links.
        const line = before.slice(before.lastIndexOf("\n|") + 1);
        const cell = line.slice(line.lastIndexOf("||") + 1);
        const links = [...cell.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)];
        const [event, city] = links.map(([, page, label]) => ({
            page: page!,
            label: label ?? page!,
        }));
        if (!week || !event || !city) continue;
        events.push({
            week,
            sponsorName: event.label,
            city: city.label,
            pointsClass: groups.class,
            champion: championOf(page.slice(index, index + CELL_LENGTH)),
            names: [event.page, event.label, city.page, city.label].map(toKey),
        });
    }
    return events;
}

/** The first name in bold. The next event may follow: it stops at a new row. */
function championOf(text: string): string | null {
    const [row] = text.split("\n|-");
    const bold = /'''(?:\[\[(?:[^\]|]*\|)?)?([^\]']+)/.exec(row!);
    return bold ? toKey(bold[1]!) : null;
}

/** An event starts at most this many days from its week. */
const DAYS_AROUND = 3;

/**
 * The event of a city in a week, or of its champion when the sources don't
 * call the city the same. Null when there is none, or several: the caller must
 * not guess.
 */
export function findEvent(
    events: CalendarEvent[],
    city: string,
    startsOn: string,
    champion?: string,
): CalendarEvent | null {
    const key = toKey(city);
    const ofWeek = events.filter(
        (event) => Math.abs(daysBetween(event.week, startsOn)) <= DAYS_AROUND,
    );
    const ofCity = ofWeek.filter((event) =>
        event.names.some((name) => ` ${name} `.includes(` ${key} `)),
    );
    if (ofCity.length === 1) return ofCity[0]!;
    if (!champion) return null;
    const won = (ofCity.length > 0 ? ofCity : ofWeek).filter(
        (event) => event.champion === toKey(champion),
    );
    return won.length === 1 ? won[0]! : null;
}

type Row = Record<string, string>;

/** Adds to the lines of Challengers what only the calendar says of them. */
export function addCalendar(rows: Row[], events: CalendarEvent[]): Row[] {
    const finals = new Map(
        rows
            .filter(({ round }) => round === "F")
            .map((row) => [row.tourney_id!, row.winner_name]),
    );
    const found = new Map<string, CalendarEvent | null>();
    return rows.map((row) => {
        if (row.tourney_level !== "C") return row;
        const id = row.tourney_id!;
        const startsOn = parseCompactDate(row.tourney_date);
        if (!found.has(id) && startsOn) {
            const { city } = splitChallengerName(row.tourney_name!);
            found.set(id, findEvent(events, city, startsOn, finals.get(id)));
        }
        const event = found.get(id);
        if (!event) return row;
        return {
            ...row,
            points_class: event.pointsClass,
            sponsor_name: event.sponsorName,
            city: event.city,
        };
    });
}
