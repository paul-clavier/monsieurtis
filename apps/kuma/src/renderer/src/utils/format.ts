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

/** "in 3 h 20 min", or the day once it is further. */
export const resetTime = (time: number, now = Date.now()): string => {
    const minutes = Math.ceil((time - now) / 60_000);
    if (minutes <= 1) return "in a minute";
    if (minutes < 60) return `in ${minutes} min`;
    if (minutes < 60 * 24) {
        const rest = minutes % 60;
        return `in ${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
    }
    return new Date(time).toLocaleString(undefined, {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const TOKENS = new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
});

export const tokens = (count: number): string => TOKENS.format(count);

/** In dollars. What is less than a cent isn't nothing. */
export const dollars = (amount: number): string =>
    amount > 0 && amount < 0.01 ? "< $0.01" : `$${amount.toFixed(2)}`;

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
    every: "minutes" | "hour" | "day" | "weekday" | "week" | "month" | "custom";
    time: string;
    /** Of the week, from Sunday. */
    day: number;
    /** Of the month. */
    date: number;
    minutes: number;
    cron: string;
}

/** They all divide an hour: the runs are evenly spread. */
export const MINUTES = [5, 10, 15, 20, 30];

export const ordinal = (day: number): string => {
    const ending = { one: "st", two: "nd", few: "rd" } as Record<
        string,
        string
    >;
    const rule = new Intl.PluralRules("en", { type: "ordinal" }).select(day);
    return `${day}${ending[rule] ?? "th"}`;
};

const pad = (value: string) => value.padStart(2, "0");

/** Reads a cron expression as one of the simple schedules, if it is one. */
export const parseSchedule = (cron: string): Schedule => {
    const [minute = "", hour = "", date, month, day = "", ...rest] = cron
        .trim()
        .split(/\s+/);
    const simple = rest.length === 0 && /^\d+$/.test(minute) && month === "*";
    const time = `${pad(hour)}:${pad(minute)}`;
    const base = { time: "09:00", day: 1, date: 1, minutes: 15, cron };
    const minutes = MINUTES.find((m) => cron.trim() === `*/${m} * * * *`);
    if (minutes) return { ...base, every: "minutes", minutes };
    if (simple && /^\d+$/.test(hour) && day === "*") {
        const number = Number(date);
        if (/^\d+$/.test(date ?? "") && number >= 1 && number <= 28)
            return { ...base, every: "month", time, date: number };
    }
    if (date !== "*") return { ...base, every: "custom" };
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

export const toCron = ({
    every,
    time,
    day,
    date,
    minutes,
    cron,
}: Schedule): string => {
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    switch (every) {
        case "minutes":
            return `*/${minutes} * * * *`;
        case "month":
            return `${minute} ${hour} ${date} * *`;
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
    const { every, time, day, date, minutes } = parseSchedule(cron);
    switch (every) {
        case "minutes":
            return `Every ${minutes} minutes`;
        case "month":
            return `The ${ordinal(date)} of the month at ${time}`;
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

/** The providers' codes for a plan or a key, wherever they are in an error. */
const PLAN_ERRORS: [RegExp, string][] = [
    [/subscription_sharing_\w*usage_limit_exceeded/, PLAN_LIMIT],
    [
        /subscription_sharing_user_not_eligible/,
        "This ChatGPT account can't be used in other apps",
    ],
    [
        /RESOURCE_EXHAUSTED/,
        "Gemini limit reached for this model: try later, or another model",
    ],
    [
        /Request too large for model .*\(TPM\)/s,
        "This session is too long for your Groq plan: use another model",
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
