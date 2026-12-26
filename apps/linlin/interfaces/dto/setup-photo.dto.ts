import { z } from "zod";

/** Body of `POST /setups/:setupId/photos/from-url`. */
export const SetupPhotoFromUrl = z.object({
    url: z
        .url({
            protocol: /^https$/,
            message: "Enter a link starting with https://",
        })
        .max(2000)
        .describe(
            "Public https link to the photo: JPEG, PNG, WebP, GIF or AVIF, 10 MB at most.",
        ),
});

export type SetupPhotoFromUrlDTO = z.infer<typeof SetupPhotoFromUrl>;
