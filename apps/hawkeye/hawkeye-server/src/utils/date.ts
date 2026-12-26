const DAY = 24 * 3600 * 1000;

/** "20250106" → "2025-01-06". Null when it isn't a full date. */
export function parseCompactDate(value: string | undefined): string | null {
    const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value ?? "");
    if (!match) return null;
    const date = `${match[1]}-${match[2]}-${match[3]}`;
    const time = Date.parse(date);
    if (Number.isNaN(time)) return null;
    // "1990-02-31" parses on some engines: refuse what doesn't round-trip.
    return new Date(time).toISOString().slice(0, 10) === date ? date : null;
}

export function addDays(date: string, days: number): string {
    return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

/** The first Monday from this date, itself included. */
export function nextMonday(date: string): string {
    const day = new Date(date).getUTCDay();
    return addDays(date, (8 - day) % 7);
}

export function daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}
