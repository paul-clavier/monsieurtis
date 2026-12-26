import { act, useApi } from "#/api";
import type { View } from "#/hooks/navigation";
import { useNavigation } from "#/hooks/navigation";
import { useStoredFlag } from "#/hooks/use-stored-flag";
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
    SidebarTrigger,
} from "@monsieurtis/ui/components/sidebar";
import { Switch } from "@monsieurtis/ui/components/switch";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import {
    CableIcon,
    ChevronRightIcon,
    CircleUserRoundIcon,
    FileCode2Icon,
    LogInIcon,
    LogOutIcon,
    PlusIcon,
    SearchIcon,
    SettingsIcon,
    SparklesIcon,
    UserRoundIcon,
    ZapIcon,
} from "lucide-react";
import { PawLogo } from "./paws";
import { SessionTree } from "./session-tree";
import { UpdateNotice } from "./update";

const NAV = "h-7 [&:not([data-active=true])>svg]:text-muted-foreground";

/** A yes/no kept by the window from one launch to the next. */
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
                    className={NAV}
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
        <Sidebar className="border-sidebar-border">
            {/* The jacket is ink in both themes. */}
            <div className="dark contents text-sidebar-foreground">
                <SidebarHeader
                    className={cn(
                        "drag h-12 shrink-0 flex-row items-center",
                        window.kuma.platform === "darwin" && "pl-20",
                    )}
                >
                    <button
                        className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm font-semibold outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                        onClick={() => go({ page: "home" })}
                    >
                        <PawLogo className="size-5 text-paw" />
                        Kuma
                    </button>
                    <SidebarTrigger className="ml-auto text-muted-foreground" />
                </SidebarHeader>
                <SidebarContent className="gap-0">
                    <SidebarGroup className="pb-1">
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    className="bg-sidebar-accent font-medium hover:bg-accent active:bg-accent"
                                    onClick={() => openDialog("new-session")}
                                >
                                    <PlusIcon />
                                    <span className="flex-1">Créer</span>
                                    <Kbd className="bg-transparent">⌘N</Kbd>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    onClick={() => openDialog("search")}
                                >
                                    <SearchIcon />
                                    <span className="flex-1">Rechercher</span>
                                    <Kbd className="bg-transparent">⌘K</Kbd>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarGroup>
                    <SidebarGroup className="py-1">
                        <SidebarMenu className="gap-px">
                            {link("Artefacts", FileCode2Icon, {
                                page: "artefacts",
                            })}
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    className={NAV}
                                    aria-expanded={triggersOpen}
                                    onClick={() =>
                                        setTriggersOpen(!triggersOpen)
                                    }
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
                                    <SidebarMenuSub className="mr-0 gap-px pr-0">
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
                                                isActive={
                                                    view.page === "triggers"
                                                }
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
                            {link("Profiles", UserRoundIcon, {
                                page: "profiles",
                            })}
                            {link("Connectors", CableIcon, {
                                page: "connectors",
                            })}
                            {link("Skills", SparklesIcon, { page: "skills" })}
                        </SidebarMenu>
                    </SidebarGroup>
                    <SessionTree routines={routines} webhooks={webhooks} />
                </SidebarContent>
                <SidebarFooter className="border-t border-sidebar-border">
                    <UpdateNotice />
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <SidebarMenuButton>
                                        <CircleUserRoundIcon />
                                        <span>
                                            {state?.user?.name ??
                                                state?.user?.email ??
                                                "Not signed in"}
                                        </span>
                                    </SidebarMenuButton>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent side="top" align="start">
                                    <DropdownMenuItem
                                        onSelect={() =>
                                            go({ page: "settings" })
                                        }
                                    >
                                        <SettingsIcon /> Settings
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    {state?.user ? (
                                        <DropdownMenuItem
                                            onSelect={() => void act("signOut")}
                                        >
                                            <LogOutIcon /> Sign out
                                        </DropdownMenuItem>
                                    ) : (
                                        <DropdownMenuItem
                                            onSelect={() => void act("signIn")}
                                        >
                                            <LogInIcon /> Sign in with
                                            MonsieurTis
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarFooter>
            </div>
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
