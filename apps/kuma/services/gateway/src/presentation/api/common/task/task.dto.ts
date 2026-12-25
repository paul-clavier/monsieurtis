import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class WebhookTaskDto extends createZodDto(
    z.object({
        token: z.string(),
        id: z.uuid(),
        contentType: z.string().optional(),
        body: z.base64(),
    }),
) {}
