import { act, useApi } from "#/api";
import type { View } from "#/hooks/navigation";
import { useNavigation } from "#/hooks/navigation";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@monsieurtis/ui/components/dropdown-menu";
import { Kbd } from "@monsieurtis/ui/components/kbd";
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    SidebarRail,
} from "@monsieurtis/ui/components/sidebar";
import { Switch } from "@monsieurtis/ui/components/switch";
import type { LucideIcon } from "lucide-react";
import {
    CableIcon,
    ChevronRightIcon,
    CircleUserRoundIcon,
    FileCode2Icon,
    LogOutIcon,
    PlusIcon,
    SearchIcon,
    SettingsIcon,
    SparklesIcon,
    UserRoundIcon,
    ZapIcon,
} from "lucide-react";
import { useState } from "react";
import { SessionTree } from "./session-tree";

/** A yes/no kept by the window from one launch to the next. */
const useStoredFlag = (key: string, initial: boolean) => {
    const [value, setValue] = useState(
        () => (localStorage.getItem(key) ?? String(initial)) === "true",
    );
    const store = (next: boolean) => {
        localStorage.setItem(key, String(next));
        setValue(next);
    };
    return [value, store] as const;
};

export const AppSidebar = () => {
    const { view, go, openDialog } = useNavigation();
    const { data: state } = useApi("getState");
    const [triggersOpen, setTriggersOpen] = useStoredFlag("triggers", false);
    const [routines, setRoutines] = useStoredFlag("show-routines", true);
    const [webhooks, setWebhooks] = useStoredFlag("show-webhooks", true);

    const link = (label: string, icon: LucideIcon, target: View) => {
        const Icon = icon;
        return (
            <SidebarMenuItem>
                <SidebarMenuButton
                    isActive={view.page === target.page}
                    onClick={() => go(target)}
                >
                    <Icon />
                    <span>{label}</span>
                </SidebarMenuButton>
            </SidebarMenuItem>
        );
    };

    return (
        <Sidebar>
            <SidebarHeader className="drag h-12 shrink-0" />
            <SidebarContent className="gap-0">
                <SidebarGroup>
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                onClick={() => openDialog("new-session")}
                            >
                                <PlusIcon />
                                <span className="flex-1">Créer</span>
                                <Kbd>⌘N</Kbd>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                onClick={() => openDialog("search")}
                            >
                                <SearchIcon />
                                <span className="flex-1">Rechercher</span>
                                <Kbd>⌘K</Kbd>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                        {link("Artefacts", FileCode2Icon, {
                            page: "artefacts",
                        })}
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                aria-expanded={triggersOpen}
                                onClick={() => setTriggersOpen(!triggersOpen)}
                            >
                                <ZapIcon />
                                <span className="flex-1">Triggers</span>
                                <ChevronRightIcon
                                    className={
                                        triggersOpen
                                            ? "rotate-90 transition-transform"
                                            : "transition-transform"
                                    }
                                />
                            </SidebarMenuButton>
                            {triggersOpen && (
                                <SidebarMenuSub>
                                    <SubSwitch
                                        label="Routines"
                                        checked={routines}
                                        onChange={setRoutines}
                                    />
                                    <SubSwitch
                                        label="Webhooks"
                                        checked={webhooks}
                                        onChange={setWebhooks}
                                    />
                                    <SidebarMenuSubItem>
                                        <SidebarMenuSubButton
                                            asChild
                                            isActive={view.page === "triggers"}
                                        >
                                            <button
                                                className="w-full"
                                                onClick={() =>
                                                    go({ page: "triggers" })
                                                }
                                            >
                                                Settings
                                            </button>
                                        </SidebarMenuSubButton>
                                    </SidebarMenuSubItem>
                                </SidebarMenuSub>
                            )}
                        </SidebarMenuItem>
                        {link("Profiles", UserRoundIcon, { page: "profiles" })}
                        {link("Connectors", CableIcon, { page: "connectors" })}
                        {link("Skills", SparklesIcon, { page: "skills" })}
                    </SidebarMenu>
                </SidebarGroup>
                <SessionTree routines={routines} webhooks={webhooks} />
            </SidebarContent>
            <SidebarFooter>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <SidebarMenuButton>
                                    <CircleUserRoundIcon />
                                    <span>
                                        {state?.user?.name ??
                                            state?.user?.email ??
                                            "Account"}
                                    </span>
                                </SidebarMenuButton>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent side="top" align="start">
                                <DropdownMenuItem
                                    onSelect={() => go({ page: "settings" })}
                                >
                                    <SettingsIcon /> Settings
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onSelect={() => void act("signOut")}
                                >
                                    <LogOutIcon /> Sign out
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    );
};

/** Whether these sessions are listed with the others. */
const SubSwitch = ({
    label,
    checked,
    onChange,
}: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) => (
    <SidebarMenuSubItem>
        <label className="flex h-7 items-center justify-between px-2 text-sm">
            {label}
            <Switch
                size="sm"
                aria-label={`Show ${label.toLowerCase()} in the list`}
                checked={checked}
                onCheckedChange={onChange}
            />
        </label>
    </SidebarMenuSubItem>
);
