export const formatDuration = (minutes: number): string => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest === 0
        ? `${hours} h`
        : `${hours} h ${String(rest).padStart(2, "0")}`;
};

export interface Durations {
    cookingDuration: number;
    heatingDuration: number;
    restDuration: number;
}

/** Cooking plus heating plus rest, in minutes: for compact lists. */
export const totalDuration = (setup: Durations): number =>
    setup.cookingDuration + setup.heatingDuration + setup.restDuration;

/** Each duration added up over `setups`. */
export const sumDurations = (setups: Durations[]): Durations =>
    setups.reduce<Durations>(
        (sum, setup) => ({
            cookingDuration: sum.cookingDuration + setup.cookingDuration,
            heatingDuration: sum.heatingDuration + setup.heatingDuration,
            restDuration: sum.restDuration + setup.restDuration,
        }),
        { cookingDuration: 0, heatingDuration: 0, restDuration: 0 },
    );

export const slugify = (value: string): string =>
    value
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

export const plural = (count: number, singular: string, pluralForm?: string) =>
    `${count} ${count === 1 ? singular : (pluralForm ?? `${singular}s`)}`;

/** Today in the viewer's time zone, as `YYYY-MM-DD`. */
export const today = (): string => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** A `YYYY-MM-DD` day, written out in the site's language. */
export const formatDay = (
    day: string,
    lang: string,
    style: "long" | "short" = "long",
): string =>
    new Intl.DateTimeFormat(lang, {
        timeZone: "UTC",
        weekday: style,
        day: "numeric",
        month: style,
        ...(style === "long" && { year: "numeric" }),
    }).format(new Date(`${day}T00:00:00Z`));
