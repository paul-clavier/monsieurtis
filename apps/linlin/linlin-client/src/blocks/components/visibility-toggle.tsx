import { useI18n } from "@/i18n/i18n";
import { cn } from "@monsieurtis/ui/lib/utils";
import { GlobeIcon, Loader2Icon, LockIcon } from "lucide-react";

interface VisibilityToggleProps {
    isPublic: boolean;
    onChange: (isPublic: boolean) => void;
    pending?: boolean;
    className?: string;
}

/**
 * Public/private switch: the knob shows a lock (private) or a globe
 * (public); the tooltip says what it means.
 */
export const VisibilityToggle = ({
    isPublic,
    onChange,
    pending,
    className,
}: VisibilityToggleProps) => {
    const { t } = useI18n();
    const Icon = pending ? Loader2Icon : isPublic ? GlobeIcon : LockIcon;
    return (
        <button
            type="button"
            role="switch"
            aria-checked={isPublic}
            aria-label={t.common.public}
            title={
                isPublic ? t.visibility.publicTitle : t.visibility.privateTitle
            }
            disabled={pending}
            onClick={() => onChange(!isPublic)}
            className={cn("visibility-toggle", className)}
            data-public={isPublic || undefined}
        >
            <span className="visibility-toggle-knob">
                <Icon className={cn(pending && "animate-spin")} />
            </span>
        </button>
    );
};
