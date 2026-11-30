import { useI18n } from "@/i18n/i18n";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { Badge } from "@monsieurtis/ui/components/badge";
import { GlobeIcon, LockIcon } from "lucide-react";

/** Corner tag on a photo for setups only their author can see. */
export const PrivateTag = () => {
    const { t } = useI18n();
    return (
        <span className="private-tag" title={t.visibility.privateTagTitle}>
            <LockIcon />
            {t.common.private}
        </span>
    );
};

export const VisibilityBadge = ({
    setup,
}: {
    setup: Pick<Setup, "isPublic">;
}) => {
    const { t } = useI18n();
    return setup.isPublic ? (
        <Badge variant="outline" title={t.visibility.publicTitle}>
            <GlobeIcon />
            {t.common.public}
        </Badge>
    ) : (
        <Badge variant="secondary" title={t.visibility.privateTitle}>
            <LockIcon />
            {t.common.private}
        </Badge>
    );
};
