import { useCanEditCatalog } from "@/api/auth";
import { tagUsageQueryOptions } from "@/api/setups";
import { TagDialog } from "@/blocks/components/tag-dialog";
import { useDeleteTag, useUpdateTagGroup } from "@/hooks/use-catalog-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import { ancestorsLabel, useTagTree } from "@/utils/tags";
import type {
    TagBranch,
    TagNode,
    TagTree,
} from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import type {
    TagGroup,
    TagWithUsage,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { TagGroupName } from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@monsieurtis/ui/components/alert-dialog";
import { Button } from "@monsieurtis/ui/components/button";
import { Input } from "@monsieurtis/ui/components/input";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupInput,
} from "@monsieurtis/ui/components/input-group";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
    CarrotIcon,
    CheckIcon,
    ChevronDownIcon,
    ChevronRightIcon,
    CookingPotIcon,
    HouseIcon,
    Loader2Icon,
    PencilIcon,
    PlusIcon,
    ScanSearchIcon,
    SearchIcon,
    XIcon,
} from "lucide-react";
import type { FormEvent } from "react";
import { createContext, useContext, useState } from "react";
import { toast } from "sonner";

type Tree = TagTree<TagWithUsage>;
type Node = TagNode<TagWithUsage>;

/** What the rows of the tree can ask the page to do. */
interface TreeActions {
    tree: Tree;
    /** Depth of the top of what is shown: depths are relative to it. */
    baseDepth: number;
    /** Not there for who can't edit tags. */
    edit: ((tag: TagWithUsage) => void) | undefined;
    addChild: (parentName: string) => void;
    focus: (name: string) => void;
}

const TreeContext = createContext<TreeActions | null>(null);
const useTreeActions = () => useContext(TreeContext)!;

/** Parents deeper than this (relative) start collapsed. */
const OPEN_DEPTH = 2;

const hasChildren = (node: Node) =>
    node.children.groups.length > 0 || node.children.ungrouped.length > 0;

const Counts = ({ tag }: { tag: TagWithUsage }) => {
    const { t } = useI18n();
    return (
        <span
            className="tag-tree-counts"
            title={`${t.tagsPage.setupCount(tag.setupCount)}, ${t.tagsPage.ingredientCount(tag.ingredientCount)}. ${t.tagsPage.countsHelp}`}
        >
            <span>
                <CookingPotIcon />
                {tag.setupCount}
            </span>
            <span>
                <CarrotIcon />
                {tag.ingredientCount}
            </span>
        </span>
    );
};

const GroupHeading = ({ group }: { group: TagGroup }) => {
    const { t } = useI18n();
    const canEdit = useCanEditCatalog();
    const update = useUpdateTagGroup();
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(group.name);
    const [error, setError] = useState<string | null>(null);

    const save = (event: FormEvent) => {
        event.preventDefault();
        const parsed = TagGroupName.safeParse(name);
        if (!parsed.success) {
            const message = parsed.error.issues[0]?.message ?? "";
            setError(t.validation[message] ?? message);
            return;
        }
        update.mutate(
            { id: group.id, data: { name: parsed.data } },
            {
                onSuccess: (saved) => {
                    toast.success(t.tagsPage.groupSaved(saved.name));
                    setEditing(false);
                },
                onError: (failure) => setError(apiErrorMessage(failure, t)),
            },
        );
    };

    if (editing) {
        return (
            <form onSubmit={save} className="tag-tree-group-form" noValidate>
                <Input
                    autoFocus
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={t.tagsPage.groupName}
                    aria-invalid={error !== null}
                    className="h-7 max-w-48 text-xs"
                />
                <Button
                    type="submit"
                    size="icon-sm"
                    disabled={update.isPending}
                    aria-label={t.tagDialog.save}
                >
                    {update.isPending ? (
                        <Loader2Icon className="animate-spin" />
                    ) : (
                        <CheckIcon />
                    )}
                </Button>
                <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => setEditing(false)}
                    aria-label={t.common.cancel}
                >
                    <XIcon />
                </Button>
                {error && <p className="text-xs text-destructive">{error}</p>}
            </form>
        );
    }

    return (
        <h3 className="tag-tree-group">
            {group.name}
            {canEdit && (
                <button
                    type="button"
                    className="tag-tree-icon"
                    onClick={() => {
                        setName(group.name);
                        setError(null);
                        setEditing(true);
                    }}
                    aria-label={t.tagsPage.renameGroup(group.name)}
                    title={t.tagsPage.renameGroup(group.name)}
                >
                    <PencilIcon />
                </button>
            )}
        </h3>
    );
};

/** Leaves as chips on one line, parents as rows below. */
const Section = ({ nodes }: { nodes: Node[] }) => {
    const { edit, focus } = useTreeActions();
    const leaves = nodes.filter((node) => !hasChildren(node));
    const parents = nodes.filter(hasChildren);
    return (
        <>
            {leaves.length > 0 && (
                <ul className="tag-tree-leaves">
                    {leaves.map(({ tag }) => (
                        <li key={tag.name}>
                            <button
                                type="button"
                                className="tag-chip"
                                onClick={() =>
                                    edit ? edit(tag) : focus(tag.name)
                                }
                                title={`${tag.setupCount} · ${tag.ingredientCount}`}
                            >
                                {tag.name}
                                <span className="tag-tree-chip-count">
                                    {tag.setupCount}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {parents.map((node) => (
                <ParentRow key={node.tag.name} node={node} />
            ))}
        </>
    );
};

const Branch = ({ branch }: { branch: TagBranch<TagWithUsage> }) => {
    const { t } = useI18n();
    return (
        <div className="tag-tree-branch">
            {branch.groups.map(({ group, nodes }) => (
                <section key={group.id}>
                    <GroupHeading group={group} />
                    <Section nodes={nodes} />
                </section>
            ))}
            {branch.ungrouped.length > 0 && (
                <section>
                    {branch.groups.length > 0 && (
                        <h3 className="tag-tree-group">
                            {t.tagsPage.ungrouped}
                        </h3>
                    )}
                    <Section nodes={branch.ungrouped} />
                </section>
            )}
        </div>
    );
};

/** A tag with tags below it: a row, then its children indented. */
const ParentRow = ({ node }: { node: Node }) => {
    const { t } = useI18n();
    const { tree, baseDepth, edit, addChild, focus } = useTreeActions();
    const [open, setOpen] = useState(node.depth - baseDepth < OPEN_DEPTH);
    const { tag } = node;
    return (
        <div className="tag-tree-node">
            <div className="tag-tree-row">
                <button
                    type="button"
                    className="tag-tree-icon"
                    onClick={() => setOpen(!open)}
                    aria-expanded={open}
                    aria-label={
                        open
                            ? t.tagsPage.collapse(tag.name)
                            : t.tagsPage.expand(tag.name)
                    }
                >
                    {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                </button>
                <button
                    type="button"
                    className="tag-tree-name"
                    onClick={() => focus(tag.name)}
                    title={t.tagsPage.focus(tag.name)}
                >
                    {tag.name}
                </button>
                {!open && (
                    <span className="tag-tree-summary">
                        {t.tagsPage.summary(
                            tree.heightOf(tag.name),
                            tree.descendantsOf(tag.name).length,
                        )}
                    </span>
                )}
                <Counts tag={tag} />
                <span className="tag-tree-actions">
                    <button
                        type="button"
                        className="tag-tree-icon"
                        onClick={() => focus(tag.name)}
                        aria-label={t.tagsPage.focus(tag.name)}
                        title={t.tagsPage.focus(tag.name)}
                    >
                        <ScanSearchIcon />
                    </button>
                    <button
                        type="button"
                        className="tag-tree-icon"
                        onClick={() => addChild(tag.name)}
                        aria-label={t.tagsPage.addChild(tag.name)}
                        title={t.tagsPage.addChild(tag.name)}
                    >
                        <PlusIcon />
                    </button>
                    {edit && (
                        <button
                            type="button"
                            className="tag-tree-icon"
                            onClick={() => edit(tag)}
                            aria-label={t.tagsPage.edit(tag.name)}
                            title={t.tagsPage.edit(tag.name)}
                        >
                            <PencilIcon />
                        </button>
                    )}
                </span>
            </div>
            {open && (
                <div className="tag-tree-indent">
                    <Branch branch={node.children} />
                </div>
            )}
        </div>
    );
};

const SearchResults = ({ tags }: { tags: TagWithUsage[] }) => {
    const { t } = useI18n();
    const { tree, edit, focus } = useTreeActions();
    if (tags.length === 0) {
        return <p className="eyebrow text-center">{t.tagsPage.empty}</p>;
    }
    return (
        <ul className="flex flex-col gap-1">
            {tags.map((tag) => {
                const ancestors = ancestorsLabel(tree, tag.name);
                const group = tree.groupOf(tag);
                return (
                    <li key={tag.name} className="tag-tree-row">
                        <button
                            type="button"
                            className="tag-tree-result"
                            onClick={() => (edit ? edit(tag) : focus(tag.name))}
                        >
                            {ancestors && (
                                <span className="text-muted-foreground">
                                    {ancestors} ›{" "}
                                </span>
                            )}
                            {tag.name}
                            {group && (
                                <span className="text-muted-foreground">
                                    {" "}
                                    ({group.name})
                                </span>
                            )}
                        </button>
                        <Counts tag={tag} />
                    </li>
                );
            })}
        </ul>
    );
};

type DialogState =
    | { mode: "create"; parentName: string | null }
    | { mode: "edit"; tag: TagWithUsage };

export const TagsPage = () => {
    const { t } = useI18n();
    const { data } = useSuspenseQuery(tagUsageQueryOptions());
    const tree = useTagTree(data);
    const canEdit = useCanEditCatalog();
    const remove = useDeleteTag();
    const [query, setQuery] = useState("");
    const [focused, setFocused] = useState<string | null>(null);
    const [dialog, setDialog] = useState<DialogState | null>(null);
    const [deleting, setDeleting] = useState<TagWithUsage | null>(null);

    // The focused tag may have been renamed or deleted meanwhile.
    const focus = focused !== null ? tree.get(focused) : undefined;
    const needle = query.trim().toLowerCase();
    const matches = tree
        .all()
        .filter(
            (tag) =>
                tag.name.includes(needle) ||
                (tree.groupOf(tag)?.name.toLowerCase().includes(needle) ??
                    false),
        )
        .sort((a, b) => a.name.localeCompare(b.name));

    const actions: TreeActions = {
        tree,
        baseDepth: 0,
        edit: canEdit ? (tag) => setDialog({ mode: "edit", tag }) : undefined,
        addChild: (parentName) => setDialog({ mode: "create", parentName }),
        focus: (name) => {
            setFocused(name);
            setQuery("");
        },
    };

    const focusNode: Node | null = focus
        ? { tag: focus, depth: 0, children: tree.branch(focus.name, 1) }
        : null;

    const confirmDelete = () => {
        if (!deleting) return;
        const { name } = deleting;
        remove.mutate(name, {
            onSuccess: () => {
                toast.success(t.tagsPage.deleted(name));
                setDeleting(null);
                if (focused === name) setFocused(deleting.parentName);
            },
            onError: (error) => toast.error(apiErrorMessage(error, t)),
        });
    };

    const deletingChildren = deleting
        ? tree.childrenOf(deleting.name).length
        : 0;

    return (
        <article className="surface sheet mx-auto flex max-w-3xl flex-col gap-6">
            <header className="flex items-center justify-between gap-4">
                <h1 className="heading">{t.tagsPage.title}</h1>
                <Button
                    onClick={() =>
                        setDialog({
                            mode: "create",
                            parentName: focus?.name ?? null,
                        })
                    }
                >
                    <PlusIcon />
                    {t.tagsPage.new}
                </Button>
            </header>
            <InputGroup>
                <InputGroupAddon>
                    <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t.tagsPage.search}
                    aria-label={t.tagsPage.search}
                />
            </InputGroup>
            <TreeContext.Provider value={actions}>
                {needle ? (
                    <SearchResults tags={matches} />
                ) : (
                    <>
                        {focus && (
                            <nav
                                className="tag-tree-crumbs"
                                aria-label={t.tagsPage.allTags}
                            >
                                <button
                                    type="button"
                                    onClick={() => setFocused(null)}
                                >
                                    <HouseIcon />
                                    {t.tagsPage.allTags}
                                </button>
                                {tree.pathOf(focus.name).map((step) => (
                                    <span key={step.name}>
                                        <ChevronRightIcon />
                                        {step.name === focus.name ? (
                                            <span aria-current="page">
                                                {step.name}
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setFocused(step.name)
                                                }
                                            >
                                                {step.name}
                                            </button>
                                        )}
                                    </span>
                                ))}
                            </nav>
                        )}
                        {focusNode ? (
                            <ParentRow
                                key={focusNode.tag.name}
                                node={focusNode}
                            />
                        ) : tree.all().length === 0 ? (
                            <p className="eyebrow text-center">
                                {t.tagsPage.empty}
                            </p>
                        ) : (
                            <Branch branch={tree.branch()} />
                        )}
                    </>
                )}
            </TreeContext.Provider>
            <TagDialog
                open={dialog !== null}
                onOpenChange={(open) => !open && setDialog(null)}
                catalog={data}
                tag={dialog?.mode === "edit" ? dialog.tag : undefined}
                initialName={dialog?.mode === "create" ? needle : ""}
                initialParentName={
                    dialog?.mode === "create" ? dialog.parentName : null
                }
                onSaved={() => setQuery("")}
                onDelete={
                    dialog?.mode === "edit"
                        ? () => {
                              setDeleting(dialog.tag);
                              setDialog(null);
                          }
                        : undefined
                }
            />
            <AlertDialog
                open={deleting !== null}
                onOpenChange={(open) =>
                    !open && !remove.isPending && setDeleting(null)
                }
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {deleting && t.tagsPage.deleteTitle(deleting.name)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleting && (
                                <span className="mb-2 flex gap-3">
                                    <span className="inline-flex items-center gap-1">
                                        <CookingPotIcon className="size-3.5" />
                                        {t.tagsPage.setupCount(
                                            deleting.setupCount,
                                        )}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <CarrotIcon className="size-3.5" />
                                        {t.tagsPage.ingredientCount(
                                            deleting.ingredientCount,
                                        )}
                                    </span>
                                </span>
                            )}
                            {t.tagsPage.deleteDescription}
                            {deleting && deletingChildren > 0 && (
                                <span className="mt-2 block">
                                    {t.tagsPage.deleteChildren(
                                        deletingChildren,
                                        deleting.parentName,
                                    )}
                                </span>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={remove.isPending}>
                            {t.common.cancel}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={(event) => {
                                event.preventDefault();
                                confirmDelete();
                            }}
                        >
                            {remove.isPending && (
                                <Loader2Icon className="animate-spin" />
                            )}
                            {t.tagsPage.deleteConfirm}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </article>
    );
};
