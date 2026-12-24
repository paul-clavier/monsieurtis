export const timeAgo = (time: number, now = Date.now()): string => {
    const minutes = Math.round((now - time) / 60_000);
    if (minutes < 1) return "now";
    if (minutes < 60) return `${minutes}m`;
    if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
    if (minutes < 60 * 24 * 7) return `${Math.round(minutes / (60 * 24))}d`;
    return new Date(time).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
    });
};

export const dateTime = (time: number): string =>
    new Date(time).toLocaleString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });

/** The last folder of a path. */
export const folderName = (path: string): string =>
    path.split(/[/\\]/).filter(Boolean).at(-1) ?? path;

export const shortPath = (path: string, home: string): string =>
    path === home || path.startsWith(`${home}/`)
        ? `~${path.slice(home.length)}`
        : path;

const DAYS = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
];

export interface Schedule {
    every: "hour" | "day" | "weekday" | "week" | "custom";
    time: string;
    day: number;
    cron: string;
}

const pad = (value: string) => value.padStart(2, "0");

/** Reads a cron expression as one of the simple schedules, if it is one. */
export const parseSchedule = (cron: string): Schedule => {
    const [minute = "", hour = "", date, month, day = "", ...rest] = cron
        .trim()
        .split(/\s+/);
    const simple =
        rest.length === 0 &&
        /^\d+$/.test(minute) &&
        date === "*" &&
        month === "*";
    const time = `${pad(hour)}:${pad(minute)}`;
    const base = { time: "09:00", day: 1, cron };
    if (simple && hour === "*" && day === "*")
        return { ...base, every: "hour", time: `00:${pad(minute)}` };
    if (simple && /^\d+$/.test(hour)) {
        if (day === "*") return { ...base, every: "day", time };
        if (day === "1-5") return { ...base, every: "weekday", time };
        if (/^[0-6]$/.test(day))
            return { ...base, every: "week", time, day: Number(day) };
    }
    return { ...base, every: "custom" };
};

export const toCron = ({ every, time, day, cron }: Schedule): string => {
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    switch (every) {
        case "hour":
            return `${minute} * * * *`;
        case "day":
            return `${minute} ${hour} * * *`;
        case "weekday":
            return `${minute} ${hour} * * 1-5`;
        case "week":
            return `${minute} ${hour} * * ${day}`;
        case "custom":
            return cron;
    }
};

export const describeCron = (cron: string): string => {
    const { every, time, day } = parseSchedule(cron);
    switch (every) {
        case "hour":
            return `Every hour at :${time.slice(3)}`;
        case "day":
            return `Every day at ${time}`;
        case "weekday":
            return `Monday to Friday at ${time}`;
        case "week":
            return `${DAYS[day]} at ${time}`;
        case "custom":
            return cron;
    }
};

export { DAYS };

export const PLAN_LIMIT = "ChatGPT usage limit reached";

/** OpenAI's codes for a ChatGPT plan, wherever they are in an error. */
const PLAN_ERRORS: [RegExp, string][] = [
    [/subscription_sharing_\w*usage_limit_exceeded/, PLAN_LIMIT],
    [
        /subscription_sharing_user_not_eligible/,
        "This ChatGPT account can't be used in other apps",
    ],
];

/** What the model's server said, out of the JSON it comes in. */
export const readableError = (error: string): string => {
    const known = PLAN_ERRORS.find(([code]) => code.test(error));
    if (known) return known[1];
    const json = /^\d{3}:? (\{.*\})/s.exec(error)?.[1];
    if (!json) return error;
    try {
        const body = JSON.parse(json) as {
            message?: string;
            detail?: string;
            error?: { message?: string };
            metadata?: { raw?: unknown; provider_name?: string };
        };
        const { raw, provider_name: host } = body.metadata ?? {};
        if (typeof raw === "string")
            return raw.includes("rate-limited upstream")
                ? `Overloaded${host ? ` at ${host}` : ""}: try again, or another model`
                : raw;
        return body.error?.message ?? body.message ?? body.detail ?? error;
    } catch {
        return error;
    }
};
