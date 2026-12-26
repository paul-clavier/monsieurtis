import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class ReplaceRoutinesDto extends createZodDto(
    z.object({
        routines: z
            .array(
                z.object({
                    id: z.uuid(),
                    cron: z.string().min(1).max(100),
                    timeZone: z.string().min(1).max(64),
                }),
            )
            .max(200)
            .refine(
                (all) => new Set(all.map(({ id }) => id)).size === all.length,
                "The same routine is there twice",
            ),
    }),
) {}
