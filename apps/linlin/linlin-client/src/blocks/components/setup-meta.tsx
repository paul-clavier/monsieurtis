import { useI18n } from "@/i18n/i18n";
import { formatDuration } from "@/utils/format";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { cn } from "@monsieurtis/ui/lib/utils";
import { ClockIcon, LayersIcon, UsersIcon } from "lucide-react";

interface SetupMetaProps {
    setup: Pick<Setup, "time" | "capacity">;
    componentCount?: number;
    className?: string;
}

export const SetupMeta = ({
    setup,
    componentCount,
    className,
}: SetupMetaProps) => {
    const { t } = useI18n();
    return (
        <dl className={cn("setup-meta", className)}>
            <div>
                <dt className="sr-only">{t.meta.time}</dt>
                <dd>
                    <ClockIcon />
                    {formatDuration(setup.time)}
                </dd>
            </div>
            {setup.capacity !== null && (
                <div>
                    <dt className="sr-only">{t.meta.serves}</dt>
                    <dd>
                        <UsersIcon />
                        {t.meta.servesCount(setup.capacity)}
                    </dd>
                </div>
            )}
            {componentCount !== undefined && componentCount > 0 && (
                <div>
                    <dt className="sr-only">{t.meta.components}</dt>
                    <dd>
                        <LayersIcon />
                        {t.meta.componentCount(componentCount)}
                    </dd>
                </div>
            )}
        </dl>
    );
};
