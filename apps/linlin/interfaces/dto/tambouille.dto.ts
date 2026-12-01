import { z } from "zod";

const SetupIds = z
    .array(z.uuid())
    .min(1, "Pick at least one setup")
    .refine(
        (ids) => new Set(ids).size === ids.length,
        "Each setup can only be picked once",
    );

/** Body of `POST /tambouilles`. */
export const TambouilleCreate = z.object({
    name: z.string().trim().min(1, "Name your cook-up").max(80),
    date: z.iso.date("Pick a date"),
    setupIds: SetupIds,
});

/** Body of `PATCH /tambouilles/:id`: omitted fields are unchanged. */
export const TambouilleUpdate = TambouilleCreate.partial();

export type TambouilleCreateDTO = z.infer<typeof TambouilleCreate>;
export type TambouilleCreateInput = z.input<typeof TambouilleCreate>;
export type TambouilleUpdateDTO = z.infer<typeof TambouilleUpdate>;
