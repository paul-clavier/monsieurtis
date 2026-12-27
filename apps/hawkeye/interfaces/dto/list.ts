import { z } from "zod";

/** "CLAY,GRASS". Nothing: no filter. */
export const listOf = <const Values extends readonly [string, ...string[]]>(
    values: Values,
) =>
    z
        .string()
        .optional()
        .transform((text) => text?.split(",").filter(Boolean) ?? [])
        .pipe(z.array(z.enum(values)));
