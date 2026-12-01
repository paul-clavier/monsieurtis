export const formatDuration = (minutes: number): string => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest === 0
        ? `${hours} h`
        : `${hours} h ${String(rest).padStart(2, "0")}`;
};

/** Cooking plus heating, in minutes: for compact lists. */
export const totalDuration = (setup: {
    cookingDuration: number;
    heatingDuration: number;
}): number => setup.cookingDuration + setup.heatingDuration;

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
