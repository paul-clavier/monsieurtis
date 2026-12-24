import { act, invoke, useApi } from "#/api";
import { useNavigation } from "#/hooks/navigation";
import { shortPath } from "#/utils/format";
import type { Conversation } from "#shared/conversation";
import type { ChangedFile, Session, Workspace } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import { ButtonGroup } from "@monsieurtis/ui/components/button-group";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@monsieurtis/ui/components/dropdown-menu";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { cn } from "@monsieurtis/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import {
    BrainIcon,
    ChevronDownIcon,
    CloudIcon,
    DiffIcon,
    FileCode2Icon,
    FileIcon,
    FolderIcon,
    GitBranchIcon,
    LaptopIcon,
    StickyNoteIcon,
    UserIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { PanelHeader } from "./panel";

/** What the buttons ask the session: it has the accesses, and its approvals. */
const REQUESTS = {
    pr: "Commit the changes of this folder, push them and open a pull request. If this is the main branch, make a new one first.",
    push: "Commit the changes of this folder and push them.",
    commit: "Commit the changes of this folder.",
};

/** Where a session runs, what it made and what it changed. */
export const EnvironmentPanel = ({
    session,
    conversation,
    onOpenArtefact,
    onClose,
}: {
    session: Session;
    conversation: Conversation | null;
    onOpenArtefact: (id: string) => void;
    onClose: () => void;
}) => {
    const { go } = useNavigation();
    const { id, folder, remote = false, status } = session;
    const { data: state } = useApi("getState");
    const { data: profiles = [] } = useApi("listProfiles");
    const { data: memories = [] } = useApi("listMemories", session.profileId);
    const { data: artefacts = [] } = useApi("listArtefacts");
    const profile =
        profiles.find((p) => p.id === session.profileId) ??
        profiles.find((p) => p.isDefault);

    // Only this computer's folders can be looked into.
    const { data: workspace, refetch } = useQuery({
        queryKey: ["readWorkspace", id],
        queryFn: () => invoke("readWorkspace", id),
        enabled: !remote,
        refetchInterval: status === "running" ? 5000 : false,
    });
    useEffect(() => {
        if (!remote) void refetch();
    }, [remote, status, refetch]);
    useEffect(() => {
        const look = () => !remote && void refetch();
        window.addEventListener("focus", look);
        return () => window.removeEventListener("focus", look);
    }, [remote, refetch]);

    const made = artefacts.filter((a) => a.sessionId === id);
    // In a repository, they are among the changes.
    const files = workspace?.files === null ? writtenFiles(conversation) : [];

    return (
        <aside
            aria-label="Environment"
            className="flex w-72 shrink-0 flex-col border-l bg-background"
        >
            <PanelHeader label="environment" onClose={onClose}>
                <span className="px-2 text-sm font-medium">Environment</span>
            </PanelHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2 *:not-last:border-b *:not-last:pb-4">
                <div>
                    <Line icon={remote ? CloudIcon : LaptopIcon}>
                        {remote ? "Remote" : "This computer"}
                    </Line>
                    {folder ? (
                        <Line
                            icon={FolderIcon}
                            title={folder}
                            onClick={
                                remote
                                    ? undefined
                                    : () => void act("reveal", id)
                            }
                        >
                            {folder.split("/").at(-1)}
                            <span className="text-muted-foreground">
                                {" · "}
                                {shortPath(
                                    folder.split("/").slice(0, -1).join("/") ||
                                        "/",
                                    state?.home ?? "",
                                )}
                            </span>
                        </Line>
                    ) : (
                        <Line
                            icon={FolderIcon}
                            onClick={
                                remote
                                    ? undefined
                                    : () => void act("reveal", id)
                            }
                        >
                            Its own folder
                        </Line>
                    )}
                    {workspace?.branch && (
                        <Line icon={GitBranchIcon} title={workspace.branch}>
                            {workspace.branch}
                        </Line>
                    )}
                    {folder && workspace && (
                        <Instructions
                            sessionId={id}
                            instructions={workspace.instructions}
                            onSaved={() => void refetch()}
                        />
                    )}
                    {profile && (
                        <>
                            <Line
                                icon={UserIcon}
                                end="Profile"
                                onClick={() =>
                                    go({ page: "profiles", id: profile.id })
                                }
                            >
                                {profile.name}
                            </Line>
                            <Line
                                icon={BrainIcon}
                                end={
                                    profile.memory
                                        ? String(memories.length)
                                        : "Off"
                                }
                                onClick={() =>
                                    go({ page: "profiles", id: profile.id })
                                }
                            >
                                Memory
                            </Line>
                        </>
                    )}
                </div>
                {made.length + files.length > 0 && (
                    <Part title="Results">
                        {made.map((artefact) => (
                            <Line
                                key={artefact.id}
                                icon={FileCode2Icon}
                                title={artefact.title}
                                onClick={() => onOpenArtefact(artefact.id)}
                            >
                                {artefact.title}
                            </Line>
                        ))}
                        {files.map((path) => (
                            <Line
                                key={path}
                                icon={FileIcon}
                                title={path}
                                onClick={() => void act("reveal", id, path)}
                            >
                                {path.split("/").at(-1)}
                            </Line>
                        ))}
                    </Part>
                )}
                {workspace?.files && (
                    <Changes sessionId={id} files={workspace.files} />
                )}
            </div>
        </aside>
    );
};

/** The files the session wrote whole, the last ones first. */
const writtenFiles = (conversation: Conversation | null): string[] => [
    ...new Set(
        (conversation?.items ?? [])
            .flatMap((item) => (item.type === "assistant" ? item.blocks : []))
            .flatMap((block) =>
                block.type === "tool" &&
                block.name === "write" &&
                block.status === "done" &&
                typeof block.args.path === "string"
                    ? [block.args.path]
                    : [],
            )
            .reverse(),
    ),
];

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
        <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">
            {title}
        </h3>
        {children}
    </section>
);

const Line = ({
    icon: Icon,
    title,
    end,
    onClick,
    children,
}: {
    icon: LucideIcon;
    title?: string;
    /** On the right, in grey. */
    end?: string;
    onClick?: () => void;
    children: ReactNode;
}) => {
    const content = (
        <>
            <Icon className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{children}</span>
            {end && (
                <span className="shrink-0 text-xs text-muted-foreground">
                    {end}
                </span>
            )}
        </>
    );
    const className =
        "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm";
    return onClick ? (
        <button
            type="button"
            title={title}
            className={cn(
                className,
                "outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
            )}
            onClick={onClick}
        >
            {content}
        </button>
    ) : (
        <div title={title} className={className}>
            {content}
        </div>
    );
};

const Instructions = ({
    sessionId,
    instructions,
    onSaved,
}: {
    sessionId: string;
    instructions: Workspace["instructions"];
    onSaved: () => void;
}) => {
    const [text, setText] = useState<string | null>(null);
    const save = async () => {
        const saved = await act("saveInstructions", sessionId, text ?? "");
        if (!saved.ok) return;
        setText(null);
        onSaved();
    };
    return (
        <>
            <Line
                icon={StickyNoteIcon}
                end={instructions?.name ?? "Add"}
                onClick={() => setText(instructions?.content ?? "")}
            >
                Instructions
            </Line>
            <Dialog
                open={text !== null}
                onOpenChange={(open) => !open && setText(null)}
            >
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Instructions</DialogTitle>
                        <DialogDescription>
                            {`Kept in ${instructions?.name ?? "AGENTS.md"}, for every session in this folder. A session reads them when it starts.`}
                        </DialogDescription>
                    </DialogHeader>
                    <Textarea
                        aria-label="Instructions"
                        className="max-h-[60vh] min-h-64 font-mono text-xs"
                        value={text ?? ""}
                        onChange={(e) => setText(e.target.value)}
                    />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setText(null)}>
                            Cancel
                        </Button>
                        <Button onClick={() => void save()}>Save</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
};

const Counts = ({ added, removed }: Omit<ChangedFile, "path">) => (
    <span className="shrink-0 text-xs tabular-nums">
        <span className="text-green-700 dark:text-green-400">
            +{added.toLocaleString()}
        </span>{" "}
        <span className="text-red-700 dark:text-red-400">
            −{removed.toLocaleString()}
        </span>
    </span>
);

const MAX_FILES = 200;

const Changes = ({
    sessionId,
    files,
}: {
    sessionId: string;
    files: ChangedFile[];
}) => {
    const [open, setOpen] = useState(false);
    const [path, setPath] = useState<string | null>(null);
    const ask = (request: keyof typeof REQUESTS) =>
        void act("sendMessage", sessionId, REQUESTS[request]);
    const total = (key: "added" | "removed") =>
        files.reduce((sum, file) => sum + file[key], 0);

    if (files.length === 0)
        return (
            <Part title="Changes">
                <p className="px-2 py-1 text-sm text-muted-foreground">None</p>
            </Part>
        );
    return (
        <Part title="Changes">
            <div className="flex items-center gap-1">
                <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`${files.length} changed files`}
                    className="flex h-8 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setOpen(!open)}
                >
                    <DiffIcon className="size-4 shrink-0 text-muted-foreground" />
                    <Counts added={total("added")} removed={total("removed")} />
                </button>
                <ButtonGroup>
                    <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => ask("pr")}
                    >
                        Create PR
                    </Button>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                size="icon-sm"
                                variant="secondary"
                                aria-label="Other actions"
                            >
                                <ChevronDownIcon />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => ask("commit")}>
                                Commit
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => ask("push")}>
                                Commit and push
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </ButtonGroup>
            </div>
            {open && (
                <div className="pt-1">
                    {files.slice(0, MAX_FILES).map((file) => (
                        <button
                            key={file.path}
                            type="button"
                            title={file.path}
                            className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => setPath(file.path)}
                        >
                            <span className="min-w-0 flex-1 truncate">
                                {file.path.split("/").at(-1)}
                            </span>
                            <Counts {...file} />
                        </button>
                    ))}
                    {files.length > MAX_FILES && (
                        <p className="px-2 py-1 text-xs text-muted-foreground">
                            and {files.length - MAX_FILES} more
                        </p>
                    )}
                </div>
            )}
            <DiffDialog
                sessionId={sessionId}
                path={path}
                onClose={() => setPath(null)}
            />
        </Part>
    );
};

const DiffDialog = ({
    sessionId,
    path,
    onClose,
}: {
    sessionId: string;
    path: string | null;
    onClose: () => void;
}) => {
    const { data, error } = useQuery({
        queryKey: ["readDiff", sessionId, path],
        queryFn: () => invoke("readDiff", sessionId, path!),
        enabled: path !== null,
        // It changes at any time.
        staleTime: 0,
        gcTime: 0,
    });
    return (
        <Dialog
            open={path !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle className="truncate pr-8 text-sm">
                        {path}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        What changed in this file
                    </DialogDescription>
                </DialogHeader>
                <pre className="selectable min-h-0 flex-1 overflow-auto rounded-md border bg-card py-2 font-mono text-xs leading-5">
                    {(error?.message ?? data ?? "")
                        .split("\n")
                        .map((line, i) => (
                            <div
                                key={i}
                                className={cn(
                                    "w-max min-w-full px-3",
                                    line.startsWith("+") &&
                                        "bg-green-500/15 text-green-900 dark:text-green-200",
                                    line.startsWith("-") &&
                                        "bg-red-500/15 text-red-900 dark:text-red-200",
                                    line.startsWith("@@") &&
                                        "text-muted-foreground",
                                )}
                            >
                                {line || " "}
                            </div>
                        ))}
                </pre>
            </DialogContent>
        </Dialog>
    );
};
