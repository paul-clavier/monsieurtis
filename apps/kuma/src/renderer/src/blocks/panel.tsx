import type { Panels } from "#/hooks/use-panels";
import type { PanelName } from "#shared/api";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@monsieurtis/ui/components/tooltip";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import {
    GlobeIcon,
    InfoIcon,
    MessagesSquareIcon,
    SquareTerminalIcon,
    XIcon,
} from "lucide-react";
import type { ReactNode } from "react";

const mac = window.kuma.platform === "darwin";

/** The shortcuts are declared in the menu bar (`menu.ts`). */
const PANELS: {
    name: PanelName;
    label: string;
    icon: LucideIcon;
    keys: string;
}[] = [
    {
        name: "environment",
        label: "Environment",
        icon: InfoIcon,
        keys: mac ? "⇧⌘E" : "Ctrl Shift E",
    },
    {
        name: "side-chat",
        label: "Side chat",
        icon: MessagesSquareIcon,
        keys: mac ? "⌘;" : "Ctrl ;",
    },
    {
        name: "terminal",
        label: "Terminal",
        icon: SquareTerminalIcon,
        keys: mac ? "⌘J" : "Ctrl J",
    },
    {
        name: "browser",
        label: "Browser",
        icon: GlobeIcon,
        keys: mac ? "⇧⌘B" : "Ctrl Shift B",
    },
];

export const PanelToggles = ({
    panels,
    available,
    onToggle,
}: {
    panels: Panels;
    /** Without this computer's folder, only the environment shows. */
    available: boolean;
    onToggle: (name: PanelName) => void;
}) => (
    <div className="flex items-center" role="group" aria-label="Panels">
        {PANELS.filter(({ name }) => available || name === "environment").map(
            ({ name, label, icon: Icon, keys }) => (
                <Tooltip key={name}>
                    <TooltipTrigger asChild>
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={label}
                            aria-pressed={panels[name]}
                            className={cn(
                                panels[name]
                                    ? "bg-accent text-accent-foreground"
                                    : "text-muted-foreground",
                            )}
                            onClick={() => onToggle(name)}
                        >
                            <Icon />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                        {label} {keys}
                    </TooltipContent>
                </Tooltip>
            ),
        )}
    </div>
);

/** A panel's top line: its name or its own controls, and a way out. */
export const PanelHeader = ({
    label,
    onClose,
    children,
}: {
    label: string;
    onClose: () => void;
    children: ReactNode;
}) => (
    <header className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
        {children}
        <Button
            size="icon-sm"
            variant="ghost"
            className="ml-auto"
            aria-label={`Close ${label}`}
            onClick={onClose}
        >
            <XIcon />
        </Button>
    </header>
);
