import { useI18n } from "@/i18n/i18n";
import { cn } from "@monsieurtis/ui/lib/utils";
import { LayersIcon, UtensilsIcon } from "lucide-react";

interface RootToggleProps {
    isRoot: boolean;
    onChange: (isRoot: boolean) => void;
    className?: string;
}

/**
 * Dish/component switch: a pill showing a plate setting (a dish of its own)
 * or stacked layers (a component of other setups).
 */
export const RootToggle = ({
    isRoot,
    onChange,
    className,
}: RootToggleProps) => {
    const { t } = useI18n();
    const Icon = isRoot ? UtensilsIcon : LayersIcon;
    return (
        <button
            type="button"
            role="switch"
            aria-checked={isRoot}
            aria-label={t.rootToggle.label}
            title={
                isRoot ? t.rootToggle.dishTitle : t.rootToggle.componentTitle
            }
            onClick={() => onChange(!isRoot)}
            className={cn("root-toggle", className)}
            data-root={isRoot || undefined}
        >
            <span className="root-toggle-icon">
                <Icon />
            </span>
            <span className="root-toggle-label">
                {isRoot ? t.rootToggle.dish : t.rootToggle.component}
            </span>
        </button>
    );
};
