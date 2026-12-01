import { z } from "zod";

export const TagName = z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Name the tag")
    .max(40)
    .regex(/^[^,]+$/, "Tags cannot contain commas");

export const TagGroupName = z.string().trim().min(1, "Name the group").max(40);

/** Body of `POST /tags`. */
export const TagCreate = z.object({
    name: TagName,
    parentName: TagName.nullable().default(null),
    groupName: TagGroupName.nullable().default(null),
});

/** Query of `GET /tags`. */
export const TagFilters = z.object({
    scope: z.enum(["used", "all"]).default("used"),
});

export type TagCreateDTO = z.infer<typeof TagCreate>;
export type TagCreateInput = z.input<typeof TagCreate>;

/** Body of `PATCH /tags/:name`: rename, move and/or regroup. */
export const TagUpdate = z.object({
    name: TagName.optional(),
    parentName: TagName.nullable().optional(),
    groupName: TagGroupName.nullable().optional(),
});

export type TagUpdateDTO = z.infer<typeof TagUpdate>;
export type TagUpdateInput = z.input<typeof TagUpdate>;

/** Body of `PATCH /tag-groups/:id`. */
export const TagGroupUpdate = z.object({
    name: TagGroupName.optional(),
    position: z.number().int().min(0).optional(),
});

export type TagGroupUpdateDTO = z.infer<typeof TagGroupUpdate>;
export type TagGroupUpdateInput = z.input<typeof TagGroupUpdate>;
