import { act, useApi } from "#/api";
import { useNavigation } from "#/hooks/navigation";
import { timeAgo } from "#/utils/format";
import type { Group, Session } from "#shared/types";
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuSub,
    ContextMenuSubContent,
    ContextMenuSubTrigger,
    ContextMenuTrigger,
} from "@monsieurtis/ui/components/context-menu";
import { Input } from "@monsieurtis/ui/components/input";
import {
    SidebarGroup,
    SidebarGroupAction,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from "@monsieurtis/ui/components/sidebar";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { cn } from "@monsieurtis/ui/lib/utils";
import {
    CalendarClockIcon,
    ChevronRightIcon,
    CircleAlertIcon,
    FolderPlusIcon,
    HandIcon,
    WebhookIcon,
} from "lucide-react";
import type { DragEvent, ReactNode } from "react";
import { useState } from "react";
import type { Deletion } from "./confirm-delete";
import { ConfirmDelete } from "./confirm-delete";

const DRAG_TYPE = "application/x-kuma";

type Dragged = { type: "session" | "group"; id: string };

const drag = (dragged: Dragged) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => {
        event.stopPropagation();
        event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(dragged));
    },
});

/** Makes an element take what is dropped on it into a group. */
const useDrop = (groupId: string | null) => {
    const [over, setOver] = useState(false);
    return {
        over,
        handlers: {
            onDragOver: (event: DragEvent) => {
                if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
                event.preventDefault();
                event.stopPropagation();
                setOver(true);
            },
            onDragLeave: () => setOver(false),
            onDrop: (event: DragEvent) => {
                event.preventDefault();
                event.stopPropagation();
                setOver(false);
                const data = event.dataTransfer.getData(DRAG_TYPE);
                if (!data) return;
                const { type, id } = JSON.parse(data) as Dragged;
                if (type === "session")
                    void act("updateSession", id, { groupId });
                else if (id !== groupId)
                    void act("updateGroup", id, { parentId: groupId });
            },
        },
    };
};

export const SessionTree = ({
    routines,
    webhooks,
}: {
    routines: boolean;
    webhooks: boolean;
}) => {
    const { data: all = [] } = useApi("listSessions");
    const { data: groups = [] } = useApi("listGroups");
    const [renaming, setRenaming] = useState<string | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    const root = useDrop(null);

    const sessions = all.filter(
        (s) =>
            (s.kind !== "routine" || routines) &&
            (s.kind !== "webhook" || webhooks),
    );
    const favorites = sessions.filter((s) => s.favorite);

    const newGroup = async (parentId: string | null) => {
        const created = await act("createGroup", "New group", parentId);
        if (created.ok) setRenaming(created.value);
    };

    const row = (session: Session, depth: number) => (
        <SessionRow
            key={session.id}
            session={session}
            groups={groups}
            depth={depth}
            renaming={renaming === session.id}
            setRenaming={setRenaming}
            onDelete={setDeletion}
        />
    );

    const level = (parentId: string | null, depth: number): ReactNode => (
        <>
            {groups
                .filter((g) => g.parentId === parentId)
                .map((group) => (
                    <GroupRow
                        key={group.id}
                        group={group}
                        depth={depth}
                        renaming={renaming === group.id}
                        setRenaming={setRenaming}
                        onDelete={setDeletion}
                        onNewGroup={() => void newGroup(group.id)}
                    >
                        {level(group.id, depth + 1)}
                    </GroupRow>
                ))}
            {sessions
                .filter((s) => s.groupId === parentId)
                .map((s) => row(s, depth))}
        </>
    );

    return (
        <>
            {favorites.length > 0 && (
                <SidebarGroup>
                    <SidebarGroupLabel>Favorites</SidebarGroupLabel>
                    <SidebarMenu>{favorites.map((s) => row(s, 0))}</SidebarMenu>
                </SidebarGroup>
            )}
            <SidebarGroup
                {...root.handlers}
                className={cn("flex-1", root.over && "bg-sidebar-accent/50")}
            >
                <SidebarGroupLabel>Sessions</SidebarGroupLabel>
                <SidebarGroupAction
                    title="New group"
                    onClick={() => void newGroup(null)}
                >
                    <FolderPlusIcon />
                </SidebarGroupAction>
                <SidebarMenu>{level(null, 0)}</SidebarMenu>
            </SidebarGroup>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </>
    );
};

const indent = (depth: number) => ({ paddingLeft: `${0.5 + depth * 0.75}rem` });

const RenameInput = ({
    name,
    depth,
    onDone,
}: {
    name: string;
    depth: number;
    onDone: (name: string | null) => void;
}) => (
    <div style={indent(depth)}>
        <Input
            autoFocus
            aria-label="Name"
            defaultValue={name}
            className="h-8"
            onFocus={(e) => e.target.select()}
            onBlur={(e) => onDone(e.target.value.trim() || null)}
            onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") onDone(null);
            }}
        />
    </div>
);

const GroupRow = ({
    group,
    depth,
    renaming,
    setRenaming,
    onDelete,
    onNewGroup,
    children,
}: {
    group: Group;
    depth: number;
    renaming: boolean;
    setRenaming: (id: string | null) => void;
    onDelete: (deletion: Deletion) => void;
    onNewGroup: () => void;
    children: ReactNode;
}) => {
    const { over, handlers } = useDrop(group.id);
    return (
        <>
            <SidebarMenuItem {...handlers}>
                {renaming ? (
                    <RenameInput
                        name={group.name}
                        depth={depth}
                        onDone={(name) => {
                            setRenaming(null);
                            if (name)
                                void act("updateGroup", group.id, { name });
                        }}
                    />
                ) : (
                    <ContextMenu>
                        <ContextMenuTrigger asChild>
                            <SidebarMenuButton
                                {...drag({ type: "group", id: group.id })}
                                style={indent(depth)}
                                aria-expanded={!group.collapsed}
                                className={cn(
                                    "text-sidebar-foreground/70",
                                    over && "bg-sidebar-accent",
                                )}
                                onClick={() =>
                                    void act("updateGroup", group.id, {
                                        collapsed: !group.collapsed,
                                    })
                                }
                            >
                                <ChevronRightIcon
                                    className={cn(
                                        "transition-transform",
                                        !group.collapsed && "rotate-90",
                                    )}
                                />
                                <span>{group.name}</span>
                            </SidebarMenuButton>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                            <ContextMenuItem
                                onSelect={() => setRenaming(group.id)}
                            >
                                Rename
                            </ContextMenuItem>
                            <ContextMenuItem onSelect={onNewGroup}>
                                New group inside
                            </ContextMenuItem>
                            <ContextMenuSeparator />
                            <ContextMenuItem
                                variant="destructive"
                                onSelect={() =>
                                    onDelete({
                                        title: `Delete the group "${group.name}"?`,
                                        detail: "Its sessions are kept.",
                                        run: () => act("deleteGroup", group.id),
                                    })
                                }
                            >
                                Delete
                            </ContextMenuItem>
                        </ContextMenuContent>
                    </ContextMenu>
                )}
            </SidebarMenuItem>
            {!group.collapsed && children}
        </>
    );
};

const StatusIcon = ({ session }: { session: Session }) => {
    if (session.status === "waiting")
        return <HandIcon aria-label="Needs you" className="text-amber-500" />;
    if (session.status === "running") return <Spinner aria-label="Running" />;
    if (session.status === "error")
        return (
            <CircleAlertIcon aria-label="Failed" className="text-destructive" />
        );
    if (session.unread)
        return (
            <span
                role="img"
                aria-label="Unread"
                className="mx-1 size-2 shrink-0 rounded-full bg-sidebar-primary"
            />
        );
    if (session.kind === "routine")
        return (
            <CalendarClockIcon aria-label="Routine" className="opacity-50" />
        );
    if (session.kind === "webhook")
        return <WebhookIcon aria-label="Webhook" className="opacity-50" />;
    return null;
};

const SessionRow = ({
    session,
    groups,
    depth,
    renaming,
    setRenaming,
    onDelete,
}: {
    session: Session;
    groups: Group[];
    depth: number;
    renaming: boolean;
    setRenaming: (id: string | null) => void;
    onDelete: (deletion: Deletion) => void;
}) => {
    const { view, go } = useNavigation();
    const active = view.page === "session" && view.id === session.id;
    const update = (change: Parameters<typeof act<"updateSession">>[2]) =>
        void act("updateSession", session.id, change);

    if (renaming)
        return (
            <SidebarMenuItem>
                <RenameInput
                    name={session.title}
                    depth={depth}
                    onDone={(title) => {
                        setRenaming(null);
                        if (title) update({ title });
                    }}
                />
            </SidebarMenuItem>
        );
    return (
        <SidebarMenuItem>
            <ContextMenu>
                <ContextMenuTrigger asChild>
                    <SidebarMenuButton
                        {...drag({ type: "session", id: session.id })}
                        style={indent(depth)}
                        isActive={active}
                        onClick={() => go({ page: "session", id: session.id })}
                        onDoubleClick={() => setRenaming(session.id)}
                    >
                        <StatusIcon session={session} />
                        <span
                            className={cn(
                                "flex-1 truncate",
                                session.unread && "font-medium",
                            )}
                        >
                            {session.title}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                            {timeAgo(session.updatedAt)}
                        </span>
                    </SidebarMenuButton>
                </ContextMenuTrigger>
                <ContextMenuContent>
                    <ContextMenuItem
                        onSelect={() => update({ favorite: !session.favorite })}
                    >
                        {session.favorite
                            ? "Remove from favorites"
                            : "Add to favorites"}
                    </ContextMenuItem>
                    <ContextMenuItem onSelect={() => setRenaming(session.id)}>
                        Rename
                    </ContextMenuItem>
                    <ContextMenuSub>
                        <ContextMenuSubTrigger>Move to</ContextMenuSubTrigger>
                        <ContextMenuSubContent>
                            <ContextMenuItem
                                disabled={session.groupId === null}
                                onSelect={() => update({ groupId: null })}
                            >
                                No group
                            </ContextMenuItem>
                            {groups.map((group) => (
                                <ContextMenuItem
                                    key={group.id}
                                    disabled={session.groupId === group.id}
                                    onSelect={() =>
                                        update({ groupId: group.id })
                                    }
                                >
                                    {group.name}
                                </ContextMenuItem>
                            ))}
                        </ContextMenuSubContent>
                    </ContextMenuSub>
                    <ContextMenuItem
                        onSelect={() => update({ unread: !session.unread })}
                    >
                        {session.unread ? "Mark as read" : "Mark as unread"}
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    <ContextMenuItem
                        variant="destructive"
                        onSelect={() =>
                            onDelete({
                                title: `Delete "${session.title}"?`,
                                detail: session.folder
                                    ? undefined
                                    : "The files in its own folder are deleted too. You can't undo this action.",
                                run: async () => {
                                    if (active) go({ page: "home" });
                                    await act("deleteSession", session.id);
                                },
                            })
                        }
                    >
                        Delete
                    </ContextMenuItem>
                </ContextMenuContent>
            </ContextMenu>
        </SidebarMenuItem>
    );
};
