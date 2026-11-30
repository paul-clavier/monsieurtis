import { photoBlobQueryOptions, photoUrl } from "@/api/setups";
import type { SetupPhoto } from "@monsieurtis/linlin-interfaces/domain/setup-photo.entity";
import { cn } from "@monsieurtis/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { UtensilsCrossedIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

/**
 * Public photos load as plain `<img src>` (lazy, HTTP-cached). Photos of a
 * private setup are fetched with the access token and shown as a blob URL.
 */
const usePhotoSrc = (
    photo: Pick<SetupPhoto, "id"> | undefined,
    isPrivate: boolean,
): string | undefined => {
    const blob = useQuery({
        ...photoBlobQueryOptions({ id: photo?.id ?? "" }),
        enabled: !!photo && isPrivate,
    }).data;
    const [objectUrl, setObjectUrl] = useState<string>();

    useEffect(() => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setObjectUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [blob]);

    if (!photo) return undefined;
    return isPrivate ? objectUrl : photoUrl(photo);
};

interface PhotoFrameProps {
    /** A ready URL (e.g. a local preview). Takes precedence over `photo`. */
    src?: string;
    /** A stored setup photo. */
    photo?: Pick<SetupPhoto, "id">;
    /** The photo's setup is private: load it with the access token. */
    isPrivate?: boolean;
    alt: string;
    caption?: ReactNode;
    className?: string;
    children?: ReactNode;
}

export const PhotoFrame = ({
    src: explicitSrc,
    photo,
    isPrivate = false,
    alt,
    caption,
    className,
    children,
}: PhotoFrameProps) => {
    const storedSrc = usePhotoSrc(explicitSrc ? undefined : photo, isPrivate);
    const src = explicitSrc ?? storedSrc;
    return (
        <figure className={cn("photo", className)}>
            <div className="photo-frame">
                {src ? (
                    <img src={src} alt={alt} loading="lazy" />
                ) : (
                    <div className="photo-empty">
                        <UtensilsCrossedIcon className="size-8" />
                    </div>
                )}
                {children}
            </div>
            {caption && <figcaption>{caption}</figcaption>}
        </figure>
    );
};
