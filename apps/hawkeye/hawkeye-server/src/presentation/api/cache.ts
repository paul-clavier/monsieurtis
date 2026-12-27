/** The data changes once a day: a browser may show it again for 5 minutes. */
export const CACHED = ["Cache-Control", "public, max-age=300"] as const;

/** Our edge keeps it for an hour: search engines read many pages at once. */
export const CACHED_AT_EDGE = [
    "Cache-Control",
    "public, max-age=300, s-maxage=3600",
] as const;
