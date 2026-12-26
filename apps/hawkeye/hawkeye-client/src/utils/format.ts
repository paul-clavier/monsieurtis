import type { Round } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

const numbers = new Intl.NumberFormat("en");
export const formatPoints = (points: number) => numbers.format(points);

const dates = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
});
export const formatDate = (date: string) => dates.format(new Date(date));

const ROUNDS: Record<Round, string> = {
    Q1: "Qualifying 1",
    Q2: "Qualifying 2",
    Q3: "Qualifying 3",
    Q4: "Qualifying 4",
    R128: "Round of 128",
    R64: "Round of 64",
    R32: "Round of 32",
    RR: "Group stage",
    R16: "Round of 16",
    QF: "Quarter-final",
    SF: "Semi-final",
    BR: "Bronze match",
    F: "Final",
    W: "Winner",
};
export const formatRound = (round: Round) => ROUNDS[round];
