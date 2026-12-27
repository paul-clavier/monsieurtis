/** The data changes once a day: a browser may show it again for 5 minutes. */
export const CACHED = ["Cache-Control", "public, max-age=300"] as const;
