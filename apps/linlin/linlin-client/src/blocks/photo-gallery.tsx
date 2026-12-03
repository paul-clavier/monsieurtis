import {
    useDeleteSetupPhoto,
    useUploadSetupPhotos,
} from "@/hooks/use-setup-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import type { SetupPhoto } from "@monsieurtis/linlin-interfaces/domain/setup-photo.entity";
import { Button } from "@monsieurtis/ui/components/button";
import { ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { PhotoFrame } from "./components/photo-frame";
import { ACCEPTED_PHOTOS } from "./components/photo-picker";

interface PhotoGalleryProps {
    setupId: string;
    label: string;
    photos: SetupPhoto[];
    isPrivate: boolean;
    /** Only the owner can add or remove photos. */
    editable: boolean;
}

export const PhotoGallery = ({
    setupId,
    label,
    photos,
    isPrivate,
    editable,
}: PhotoGalleryProps) => {
    const input = useRef<HTMLInputElement>(null);
    const upload = useUploadSetupPhotos(setupId);
    const remove = useDeleteSetupPhoto();
    const { t } = useI18n();

    const onFiles = (files: FileList | null) => {
        const selected = Array.from(files ?? []);
        if (selected.length === 0) return;
        upload.mutate(selected, {
            onSuccess: () => toast.success(t.gallery.pinned(selected.length)),
            onError: (error) => toast.error(apiErrorMessage(error, t)),
        });
    };

    return (
        <section className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4">
                <h2 className="form-section-title m-0">{t.gallery.title}</h2>
                {editable && (
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={upload.isPending}
                        onClick={() => input.current?.click()}
                    >
                        {upload.isPending ? (
                            <Loader2Icon className="animate-spin" />
                        ) : (
                            <ImagePlusIcon />
                        )}
                        {t.gallery.add}
                    </Button>
                )}
                <input
                    ref={input}
                    type="file"
                    accept={ACCEPTED_PHOTOS}
                    multiple
                    hidden
                    onChange={(event) => {
                        onFiles(event.target.files);
                        event.target.value = "";
                    }}
                />
            </div>
            {photos.length === 0 ? (
                <p className="eyebrow">{t.gallery.none}</p>
            ) : (
                <div className="photo-strip">
                    {photos.map((photo, index) => (
                        <PhotoFrame
                            key={photo.id}
                            photo={photo}
                            isPrivate={isPrivate}
                            alt={t.gallery.alt(label, index + 1)}
                        >
                            {editable && (
                                <Button
                                    size="icon-xs"
                                    variant="secondary"
                                    className="photo-action"
                                    disabled={
                                        remove.isPending &&
                                        remove.variables === photo.id
                                    }
                                    onClick={() =>
                                        remove.mutate(photo.id, {
                                            onError: (error) =>
                                                toast.error(
                                                    apiErrorMessage(error, t),
                                                ),
                                        })
                                    }
                                    aria-label={t.gallery.remove}
                                >
                                    <Trash2Icon />
                                </Button>
                            )}
                        </PhotoFrame>
                    ))}
                </div>
            )}
        </section>
    );
};
