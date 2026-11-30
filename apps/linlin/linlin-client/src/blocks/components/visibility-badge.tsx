import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { Badge } from "@monsieurtis/ui/components/badge";
import { GlobeIcon, LockIcon } from "lucide-react";

/** Corner tag on a photo for setups only their author can see. */
export const PrivateTag = () => (
    <span className="private-tag" title="Only you can see this setup">
        <LockIcon />
        Private
    </span>
);

export const VisibilityBadge = ({
    setup,
}: {
    setup: Pick<Setup, "isPublic">;
}) =>
    setup.isPublic ? (
        <Badge variant="outline" title="Anyone can read it, even signed out">
            <GlobeIcon />
            Public
        </Badge>
    ) : (
        <Badge variant="secondary" title="Only you can see it">
            <LockIcon />
            Private
        </Badge>
    );
