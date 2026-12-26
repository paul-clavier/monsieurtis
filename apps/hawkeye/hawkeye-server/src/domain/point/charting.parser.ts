import type { PointOutcome } from "@monsieurtis/hawkeye-interfaces/domain/match.entity";

export interface ChartedPoint {
    outcome: PointOutcome;
    serveNo: 1 | 2 | null;
    rallyLength: number | null;
}

/** One letter per kind of shot: forehand, backhand, slice, volley… */
const SHOTS = /[fbrsvzopuylmhijktq]/g;
const FAULT = /^[nwdxge!]+$/;

/**
 * Reads the shots of a point, as the Match Charting Project writes them:
 * "6b29f18n@" is a serve down the T, a slice return, and a forehand in the net
 * that was an unforced error. See the "instructions" sheet of the project.
 */
export function parseChartedPoint(first: string, second: string): ChartedPoint {
    const isSecond = second !== "";
    const code = (isSecond ? second : first).trim();
    const serveNo = isSecond ? 2 : 1;
    const unknown: ChartedPoint = {
        outcome: "UNKNOWN",
        serveNo,
        rallyLength: null,
    };
    // S and R: the point wasn't seen. P and Q: a penalty.
    if (code === "" || /^[SRPQ]/.test(code)) {
        return { ...unknown, serveNo: null };
    }

    // "c" is a let, "+" a serve and volley: neither changes the point.
    const serve = /^c*[0456]?\+?/.exec(code)![0];
    const rally = code.slice(serve.length);
    if (FAULT.test(rally)) {
        return isSecond
            ? { outcome: "DOUBLE_FAULT", serveNo, rallyLength: 0 }
            : unknown;
    }
    const shots = rally.match(SHOTS)?.length ?? 0;
    if (shots === 0) {
        if (rally.includes("*")) {
            return { outcome: "ACE", serveNo, rallyLength: 1 };
        }
        if (rally.includes("#")) {
            return { outcome: "UNRETURNED_SERVE", serveNo, rallyLength: 1 };
        }
        return unknown;
    }
    if (rally.endsWith("*")) {
        return { outcome: "WINNER", serveNo, rallyLength: shots + 1 };
    }
    // The last shot missed, so it isn't in the count.
    if (rally.endsWith("#")) {
        const outcome = shots === 1 ? "UNRETURNED_SERVE" : "FORCED_ERROR";
        return { outcome, serveNo, rallyLength: shots };
    }
    if (rally.endsWith("@")) {
        return { outcome: "UNFORCED_ERROR", serveNo, rallyLength: shots };
    }
    return unknown;
}
