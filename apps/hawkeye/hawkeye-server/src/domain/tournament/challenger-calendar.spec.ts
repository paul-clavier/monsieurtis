import { describe, expect, it } from "vitest";
import {
    addCalendar,
    findEvent,
    parseChallengerCalendar,
} from "./challenger-calendar";

const event = (name: string, city: string, points: number, champion: string) =>
    `[[2026 ${name}|${name}]]<br/>[[${city}, X|${city}]], X <br/> Clay – Challenger ${points} – 32S/24Q/16D<br/>[[2026 ${name} – Singles|Singles]] || {{flagicon|FRA}} '''[[${champion} (tennis)|${champion}]]'''<br />6–4 || [[Loser]]`;

const PAGE = `
|rowspan=4|August 17{{efn|The [[Old Open]] of [[Cancún]] moved.}}||rowspan=2|${event("Prague Open", "Prague", 50, "Ann One")}
|-valign=top
|{{flagicon|USA}} '''[[Doubles Winner]]'''
|-valign=top
|rowspan=2|${event("Advantage Open", "Prague", 75, "Bob Two")}
|-valign=top
|rowspan=2|August 24||rowspan=2|${event("Neckarcup", "Bad Rappenau", 100, "Émilio Nava")}
`;

/** How the page is written before the season. */
const NEXT_SEASON = `
| rowspan="2" |4 Jan
| rowspan="2" |[[2027 Bengaluru Open|Bengaluru Open]]
[[Bengaluru]], India
Hard – Challenger 125 – 32S/24Q/16D
|
|-
`;

describe("the calendar of Challengers", () => {
    const events = parseChallengerCalendar(PAGE, 2026);

    it("reads the week, the city and the points", () => {
        expect(events).toHaveLength(3);
        expect(events[0]).toMatchObject({ city: "Prague" });
        expect(events[2]).toMatchObject({
            week: "2026-08-24",
            sponsorName: "Neckarcup",
            city: "Bad Rappenau",
            pointsClass: "100",
            champion: "emilio nava",
        });
        expect(parseChallengerCalendar(NEXT_SEASON, 2027)).toMatchObject([
            { week: "2027-01-04", city: "Bengaluru", champion: null },
        ]);
    });

    it("finds an event by its city, then by who won it", () => {
        const find = (city: string, date: string, champion?: string) =>
            findEvent(events, city, date, champion)?.pointsClass;
        expect(find("Bad Rappenau", "2026-08-25")).toBe("100");
        expect(find("Heilbronn", "2026-08-24", "Emilio Nava")).toBe("100");
        expect(find("Prague", "2026-08-17", "Bob Two")).toBe("75");
    });

    it("doesn't guess", () => {
        expect(findEvent(events, "Prague", "2026-08-17")).toBeNull();
        expect(findEvent(events, "Bad Rappenau", "2026-08-10")).toBeNull();
        expect(findEvent(events, "Heilbronn", "2026-08-24")).toBeNull();
    });

    it("completes the lines of Challengers only", () => {
        const row = {
            tourney_id: "2026-1",
            tourney_name: "Bad Rappenau 2 CH",
            tourney_level: "C",
            tourney_date: "20260824",
            round: "F",
            winner_name: "Emilio Nava",
        };
        const [challenger, tour] = addCalendar(
            [row, { ...row, tourney_id: "2026-2", tourney_level: "A" }],
            events,
        );
        expect(challenger).toMatchObject({ points_class: "100" });
        expect(tour).not.toHaveProperty("points_class");
    });
});
