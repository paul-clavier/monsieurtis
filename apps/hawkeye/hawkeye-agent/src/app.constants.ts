export const PORT = Number(process.env.PORT ?? 8020);
/** On a laptop, only for the laptop: nothing here asks who is calling. */
export const HOST = process.env.HOST ?? "127.0.0.1";

export const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
/** The one with the most free questions a day. */
export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";

/** The only address it calls, besides Google: never one from a question. */
export const HAWKEYE_API_URL =
    process.env.HAWKEYE_API_URL ?? "http://localhost:8000/api";
