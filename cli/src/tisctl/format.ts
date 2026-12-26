import { paint } from "../utils/log";
import type { LogEntry } from "./google";

const UNITS = { s: 1, m: 60, h: 3600, d: 86_400 } as const;

/** `90m` → milliseconds, or null when it isn't a duration. */
export const parseDuration = (text: string): number | null => {
    const match = /^(\d+)([smhd])$/.exec(text);
    if (!match) return null;
    return Number(match[1]) * UNITS[match[2] as keyof typeof UNITS] * 1000;
};

/** How long, as kubectl says it: `45s`, `12m`, `5h`, `3d`. */
export const duration = (ms: number): string => {
    const seconds = Math.max(0, Math.round(ms / 1000));
    if (seconds < 120) return `${seconds}s`;
    if (seconds < 2 * 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 2 * 86_400) return `${Math.floor(seconds / 3600)}h`;
    return `${Math.floor(seconds / 86_400)}d`;
};

export const age = (time: string | undefined, now = Date.now()): string =>
    time ? duration(now - Date.parse(time)) : "-";

const COLOR = new RegExp(String.raw`\u001b\[\d+m`, "g");
const width = (cell: string) => cell.replace(COLOR, "").length;

export const table = (headers: string[], rows: string[][]): string => {
    const widths = headers.map((header, i) =>
        Math.max(header.length, ...rows.map((row) => width(row[i] ?? ""))),
    );
    const line = (cells: string[]) =>
        cells
            .map((cell, i) => cell + " ".repeat(widths[i]! - width(cell)))
            .join("   ")
            .trimEnd();
    return [line(headers), ...rows.map(line)].join("\n");
};

/** Anyone can write in a log, by calling a service: nothing for the terminal. */
const CONTROL = new RegExp(
    String.raw`[\u0000-\u0008\u000b-\u001f\u007f-\u009f]`,
    "g",
);
const clean = (text: string) => text.replace(COLOR, "").replace(CONTROL, "");

const pathOf = (url: string) => {
    const path = /^https?:\/\/[^/]+(.*)$/.exec(url)?.[1];
    // What follows can hold a sign-in code.
    return (path ?? url).split("?")[0] || "/";
};

const field = (from: unknown, key: string): unknown =>
    from && typeof from === "object"
        ? (from as Record<string, unknown>)[key]
        : undefined;

/** What the login stack (Ory) says next to its message. */
const details = (payload: Record<string, unknown>): string[] => {
    const { error, http_request: request, http_response: response } = payload;
    const path = field(request, "path");
    return [
        field(response, "status"),
        field(request, "method"),
        typeof path === "string" ? pathOf(path) : undefined,
        typeof error === "string"
            ? error
            : (field(error, "reason") ?? field(error, "message")),
    ]
        .filter((part) => typeof part === "string" || typeof part === "number")
        .map(String);
};

const messageOf = (entry: LogEntry): string => {
    const { textPayload, jsonPayload, httpRequest, protoPayload } = entry;
    if (textPayload !== undefined) return textPayload;
    const text = jsonPayload?.message ?? jsonPayload?.msg;
    if (typeof text === "string")
        return [text, ...details(jsonPayload!)].join(" ");
    if (jsonPayload) return JSON.stringify(jsonPayload);
    if (httpRequest)
        return [
            httpRequest.status,
            httpRequest.requestMethod,
            pathOf(httpRequest.requestUrl ?? ""),
            httpRequest.latency &&
                `${Math.round(Number.parseFloat(httpRequest.latency) * 1000)}ms`,
        ]
            .filter(Boolean)
            .join(" ");
    return protoPayload?.status?.message ?? protoPayload?.methodName ?? "";
};

const BAD = new Set(["ERROR", "CRITICAL", "ALERT", "EMERGENCY"]);

export const logLine = (entry: LogEntry): string => {
    const time = new Date(entry.timestamp).toLocaleString("sv-SE");
    const container = entry.labels?.container_name;
    const message = clean(messageOf(entry)).trimEnd();
    const severity = entry.severity ?? "";
    return [
        paint("dim", time),
        ...(container ? [paint("cyan", clean(container))] : []),
        BAD.has(severity)
            ? paint("red", message)
            : severity === "WARNING"
              ? paint("yellow", message)
              : message,
    ].join(" ");
};
