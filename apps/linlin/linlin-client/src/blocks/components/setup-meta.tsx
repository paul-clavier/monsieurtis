import { useI18n } from "@/i18n/i18n";
import { formatDuration } from "@/utils/format";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { cn } from "@monsieurtis/ui/lib/utils";
import {
    ClockIcon,
    FlameIcon,
    HourglassIcon,
    LayersIcon,
    UsersIcon,
} from "lucide-react";
import type { ReactNode } from "react";

interface SetupMetaProps {
    setup: Pick<
        Setup,
        "cookingDuration" | "heatingDuration" | "restDuration" | "capacity"
    >;
    componentCount?: number;
    /** The durations add up the setup's sub-recipes: say so. */
    withSubRecipes?: boolean;
    className?: string;
    /** Items before the durations. */
    lead?: ReactNode;
    /** Items after the rest. */
    children?: ReactNode;
    "aria-live"?: "polite";
}

export const SetupMeta = ({
    setup,
    componentCount,
    withSubRecipes = false,
    className,
    lead,
    children,
    "aria-live": ariaLive,
}: SetupMetaProps) => {
    const { t } = useI18n();
    const label = (name: string) =>
        withSubRecipes ? t.meta.withSubRecipes(name) : name;
    const durations = [
        {
            key: "cooking",
            label: label(t.meta.cookingDuration),
            minutes: setup.cookingDuration,
            icon: <ClockIcon />,
            always: true,
        },
        {
            key: "heating",
            label: label(t.meta.heatingDuration),
            minutes: setup.heatingDuration,
            icon: <FlameIcon />,
            always: false,
        },
        {
            key: "rest",
            label: label(t.meta.restDuration),
            minutes: setup.restDuration,
            icon: <HourglassIcon />,
            always: false,
        },
    ];
    return (
        <dl className={cn("setup-meta", className)} aria-live={ariaLive}>
            {lead}
            {durations
                .filter((duration) => duration.always || duration.minutes > 0)
                .map((duration) => (
                    <div key={duration.key} title={duration.label}>
                        <dt className="sr-only">{duration.label}</dt>
                        <dd>
                            {duration.icon}
                            {formatDuration(duration.minutes)}
                        </dd>
                    </div>
                ))}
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
            {children}
        </dl>
    );
};
