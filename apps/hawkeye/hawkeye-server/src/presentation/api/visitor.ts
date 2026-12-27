import { createHmac } from "node:crypto";

/** Who asks, as a hash that changes every day: enough to count, not to know who. */
export const hashOfDay = (
    who: string,
    secret = "laptop",
    today = new Date().toISOString().slice(0, 10),
): string =>
    createHmac("sha256", secret).update(`${today} ${who}`).digest("hex");
