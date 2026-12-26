import { act, useApi } from "#/api";
import {
    ArtefactFrame,
    DownloadArtefact,
    iconOf,
} from "#/blocks/artefact-frame";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { Mark, Row, Rows } from "#/blocks/rows";
import { Scripts } from "#/blocks/scripts";
import { useNavigation } from "#/hooks/navigation";
import { Page, PageHeader } from "#/layouts/page";
import { timeAgo } from "#/utils/format";
import type { Artefact, ArtefactGroup } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@monsieurtis/ui/components/dropdown-menu";
import {
    Empty,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@monsieurtis/ui/components/empty";
import { Input } from "@monsieurtis/ui/components/input";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@monsieurtis/ui/components/tabs";
import { cn } from "@monsieurtis/ui/lib/utils";
import {
    ArrowLeftIcon,
    ChevronRightIcon,
    EllipsisIcon,
    FileCode2Icon,
    FolderPlusIcon,
    PlusIcon,
} from "lucide-react";
import type { DragEvent, ReactNode } from "react";
import { useState } from "react";

const DRAG_TYPE = "application/x-kuma-artefact";

export const ArtefactsPage = ({
    id,
    tab,
}: {
    id?: string;
    tab?: "scripts";
}) => {
    const { go } = useNavigation();
    const { data: artefacts } = useApi("listArtefacts");
    const { data: groups = [] } = useApi("listArtefactGroups");
    const [adding, setAdding] = useState(false);
    const [renaming, setRenaming] = useState<string | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    const open = artefacts?.find((a) => a.id === id);

    if (open)
        return (
            <div className="flex h-full flex-col">
                <PageHeader
                    divided
                    title={
                        renaming === open.id ? (
                            <NameInput
                                name={open.title}
                                onDone={(title) => {
                                    setRenaming(null);
                                    if (title)
                                        void act(
                                            "renameArtefact",
                                            open.id,
                                            title,
                                        );
                                }}
                            />
                        ) : (
                            <button
                                type="button"
                                title="Rename"
                                className="no-drag max-w-full truncate rounded-sm px-1 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={() => setRenaming(open.id)}
                            >
                                {open.title}
                            </button>
                        )
                    }
                >
                    <DownloadArtefact artefact={open} />
                    {open.sessionId && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                go({ page: "session", id: open.sessionId! })
                            }
                        >
                            Open session
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => go({ page: "artefacts" })}
                    >
                        <ArrowLeftIcon /> Artefacts
                    </Button>
                </PageHeader>
                <ArtefactFrame
                    key={`${open.id}-${open.updatedAt}`}
                    artefact={open}
                />
            </div>
        );

    /** Makes a group, named right away. */
    const newGroup = async (artefactId?: string) => {
        const created = await act("createArtefactGroup", "New group");
        if (!created.ok) return;
        if (artefactId) await act("moveArtefact", artefactId, created.value);
        setRenaming(created.value);
    };

    const rows = (inside: Artefact[], group: ArtefactGroup | null) =>
        inside.map((artefact) => (
            <ArtefactRow
                key={artefact.id}
                artefact={artefact}
                group={group}
                groups={groups}
                renaming={renaming === artefact.id}
                setRenaming={setRenaming}
                onDelete={setDeletion}
                onNewGroup={() => void newGroup(artefact.id)}
            />
        ));
    const grouped = new Set(groups.flatMap((g) => g.artefactIds));

    return (
        <Tabs
            value={tab ?? "apps"}
            onValueChange={(next) =>
                go(
                    next === "scripts"
                        ? { page: "artefacts", tab: "scripts" }
                        : { page: "artefacts" },
                )
            }
            className="h-full"
        >
            <Page
                title="Artefacts"
                actions={
                    <>
                        <TabsList variant="line" className="no-drag mr-2 h-8">
                            <TabsTrigger value="apps">Apps</TabsTrigger>
                            <TabsTrigger value="scripts">Scripts</TabsTrigger>
                        </TabsList>
                        {tab ? (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setAdding(true)}
                            >
                                <PlusIcon /> New script
                            </Button>
                        ) : (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void newGroup()}
                            >
                                <FolderPlusIcon /> New group
                            </Button>
                        )}
                    </>
                }
            >
                <TabsContent value="scripts" className="flex flex-col gap-4">
                    <Scripts adding={adding} onAdded={() => setAdding(false)} />
                </TabsContent>
                <TabsContent value="apps" className="flex flex-col gap-10">
                    {artefacts?.length === 0 && (
                        <Empty>
                            <EmptyHeader>
                                <EmptyMedia variant="icon">
                                    <FileCode2Icon />
                                </EmptyMedia>
                                <EmptyTitle>No apps yet</EmptyTitle>
                            </EmptyHeader>
                        </Empty>
                    )}
                    {groups.map((group) => (
                        <GroupSection
                            key={group.id}
                            group={group}
                            renaming={renaming === group.id}
                            setRenaming={setRenaming}
                            onDelete={setDeletion}
                        >
                            <Rows empty="Empty">
                                {rows(
                                    (artefacts ?? []).filter((a) =>
                                        group.artefactIds.includes(a.id),
                                    ),
                                    group,
                                )}
                            </Rows>
                        </GroupSection>
                    ))}
                    {/* Dropping here takes it out of its group. */}
                    <DropArea groupId={null}>
                        <Rows>
                            {rows(
                                (artefacts ?? []).filter(
                                    (a) => !grouped.has(a.id),
                                ),
                                null,
                            )}
                        </Rows>
                    </DropArea>
                </TabsContent>
                <ConfirmDelete
                    deletion={deletion}
                    onClose={() => setDeletion(null)}
                />
            </Page>
        </Tabs>
    );
};

/** Takes the artefacts dropped on it into a group. */
const DropArea = ({
    groupId,
    children,
}: {
    groupId: string | null;
    children: ReactNode;
}) => {
    const [over, setOver] = useState(false);
    return (
        <div
            className={cn(
                "flex flex-col gap-3 rounded-lg",
                over && "ring-2 ring-ring ring-offset-4 ring-offset-background",
            )}
            onDragOver={(event: DragEvent) => {
                if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
                event.preventDefault();
                setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event: DragEvent) => {
                setOver(false);
                const id = event.dataTransfer.getData(DRAG_TYPE);
                if (!id) return;
                event.preventDefault();
                void act("moveArtefact", id, groupId);
            }}
        >
            {children}
        </div>
    );
};

const NameInput = ({
    name,
    onDone,
}: {
    name: string;
    /** `null`: nothing was changed. */
    onDone: (name: string | null) => void;
}) => (
    <Input
        autoFocus
        aria-label="Name"
        defaultValue={name}
        className="no-drag h-7 max-w-80 px-2"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
            const next = e.target.value.trim();
            onDone(next && next !== name ? next : null);
        }}
        onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.value = name;
            if (["Enter", "Escape"].includes(e.key)) e.currentTarget.blur();
        }}
    />
);

const Menu = ({ label, children }: { label: string; children: ReactNode }) => (
    <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <Button
                size="icon-sm"
                variant="ghost"
                className="text-muted-foreground"
                aria-label={label}
                title={label}
            >
                <EllipsisIcon />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
            align="end"
            // The name's field has the focus by then.
            onCloseAutoFocus={(e) => e.preventDefault()}
        >
            {children}
        </DropdownMenuContent>
    </DropdownMenu>
);

const GroupSection = ({
    group,
    renaming,
    setRenaming,
    onDelete,
    children,
}: {
    group: ArtefactGroup;
    renaming: boolean;
    setRenaming: (id: string | null) => void;
    onDelete: (deletion: Deletion) => void;
    children: ReactNode;
}) => (
    <section>
        <DropArea groupId={group.id}>
            <div className="flex min-h-8 items-center gap-2">
                {renaming ? (
                    <div className="flex-1">
                        <NameInput
                            name={group.name}
                            onDone={(name) => {
                                setRenaming(null);
                                if (name)
                                    void act("updateArtefactGroup", group.id, {
                                        name,
                                    });
                            }}
                        />
                    </div>
                ) : (
                    <button
                        type="button"
                        aria-expanded={!group.collapsed}
                        className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() =>
                            void act("updateArtefactGroup", group.id, {
                                collapsed: !group.collapsed,
                            })
                        }
                    >
                        <ChevronRightIcon
                            className={cn(
                                "size-4 shrink-0 text-muted-foreground transition-transform",
                                !group.collapsed && "rotate-90",
                            )}
                        />
                        <h2 className="truncate text-base font-semibold">
                            {group.name}
                        </h2>
                    </button>
                )}
                <Menu label={`Options of ${group.name}`}>
                    <DropdownMenuItem onSelect={() => setRenaming(group.id)}>
                        Rename
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        variant="destructive"
                        onSelect={() =>
                            onDelete({
                                title: `Delete the group "${group.name}"?`,
                                detail: "Its artefacts are kept.",
                                run: () => act("deleteArtefactGroup", group.id),
                            })
                        }
                    >
                        Delete
                    </DropdownMenuItem>
                </Menu>
            </div>
            {!group.collapsed && children}
        </DropArea>
    </section>
);

const ArtefactRow = ({
    artefact,
    group,
    groups,
    renaming,
    setRenaming,
    onDelete,
    onNewGroup,
}: {
    artefact: Artefact;
    group: ArtefactGroup | null;
    groups: ArtefactGroup[];
    renaming: boolean;
    setRenaming: (id: string | null) => void;
    onDelete: (deletion: Deletion) => void;
    onNewGroup: () => void;
}) => {
    const { go } = useNavigation();
    const { id, title } = artefact;
    const mark = <Mark name={title} icon={iconOf(artefact)} />;
    if (renaming)
        return (
            <div
                role="listitem"
                className="flex min-h-12 items-center gap-2.5 px-4 py-2"
            >
                {mark}
                <NameInput
                    name={title}
                    onDone={(next) => {
                        setRenaming(null);
                        if (next) void act("renameArtefact", id, next);
                    }}
                />
            </div>
        );
    return (
        <div
            draggable
            onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, id)}
        >
            <Row
                icon={mark}
                name={title}
                onOpen={() => go({ page: "artefacts", id })}
            >
                <span className="mr-2 text-xs text-muted-foreground tabular-nums">
                    {timeAgo(artefact.updatedAt)}
                </span>
                <Menu label={`Options of ${title}`}>
                    <DropdownMenuItem onSelect={() => setRenaming(id)}>
                        Rename
                    </DropdownMenuItem>
                    <DropdownMenuSub>
                        <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                            <DropdownMenuItem
                                disabled={group === null}
                                onSelect={() =>
                                    void act("moveArtefact", id, null)
                                }
                            >
                                No group
                            </DropdownMenuItem>
                            {groups.map((g) => (
                                <DropdownMenuItem
                                    key={g.id}
                                    disabled={g.id === group?.id}
                                    onSelect={() =>
                                        void act("moveArtefact", id, g.id)
                                    }
                                >
                                    {g.name}
                                </DropdownMenuItem>
                            ))}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={onNewGroup}>
                                New group
                            </DropdownMenuItem>
                        </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        variant="destructive"
                        onSelect={() =>
                            onDelete({
                                title: `Delete "${title}"?`,
                                run: () => act("deleteArtefact", id),
                            })
                        }
                    >
                        Delete
                    </DropdownMenuItem>
                </Menu>
            </Row>
        </div>
    );
};
