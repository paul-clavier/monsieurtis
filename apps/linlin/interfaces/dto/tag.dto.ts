import { z } from "zod";

export const TagName = z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Name the tag")
    .max(40)
    .regex(/^[^,]+$/, "Tags cannot contain commas");

export const TagCategoryName = z.string().trim().min(1).max(40);

/** Body of `POST /tags`. */
export const TagCreate = z.object({
    name: TagName,
    categoryName: TagCategoryName.nullable().default(null),
});

/** Query of `GET /tags`. */
export const TagFilters = z.object({
    scope: z.enum(["used", "all"]).default("used"),
});

export type TagCreateDTO = z.infer<typeof TagCreate>;
export type TagCreateInput = z.input<typeof TagCreate>;

/** Body of `PATCH /tags/:name`: rename and/or change category. */
export const TagUpdate = z.object({
    name: TagName.optional(),
    categoryName: TagCategoryName.nullable().optional(),
});

export type TagUpdateDTO = z.infer<typeof TagUpdate>;
export type TagUpdateInput = z.input<typeof TagUpdate>;
