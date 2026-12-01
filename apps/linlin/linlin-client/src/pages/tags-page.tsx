import { ApiError } from "@/api/http";
import { tagUsageQueryOptions } from "@/api/setups";
import { CreateTagDialog } from "@/blocks/components/create-tag-dialog";
import { useDeleteTag, useUpdateTag } from "@/hooks/use-catalog-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import { groupTagsByCategory, OTHER_CATEGORY } from "@/utils/tags";
import type { TagWithUsage } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { TagName } from "@monsieurtis/linlin-interfaces/dto/tag.dto";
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
    CookingPotIcon,
    Loader2Icon,
    PencilIcon,
    PlusIcon,
    SearchIcon,
    Trash2Icon,
    XIcon,
} from "lucide-react";
import type { FormEvent } from "react";
import { useId, useState } from "react";
import { toast } from "sonner";

const categoriesOf = (tags: TagWithUsage[]) =>
    [
        ...new Set(
            tags
                .map((tag) => tag.categoryName)
                .filter((name): name is string => name !== null),
        ),
    ].sort();

interface TagRowProps {
    tag: TagWithUsage;
    categoriesListId: string;
    onDelete: (tag: TagWithUsage) => void;
}

const TagRow = ({ tag, categoriesListId, onDelete }: TagRowProps) => {
    const { t } = useI18n();
    const update = useUpdateTag();
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(tag.name);
    const [category, setCategory] = useState(tag.categoryName ?? "");
    const [error, setError] = useState<string | null>(null);

    const startEditing = () => {
        setName(tag.name);
        setCategory(tag.categoryName ?? "");
        setError(null);
        setEditing(true);
    };

    const save = (event: FormEvent) => {
        event.preventDefault();
        const parsed = TagName.safeParse(name);
        if (!parsed.success) {
            const message = parsed.error.issues[0]?.message ?? "";
            setError(t.validation[message] ?? message);
            return;
        }
        update.mutate(
            {
                name: tag.name,
                data: {
                    name: parsed.data,
                    categoryName: category.trim() || null,
                },
            },
            {
                onSuccess: (saved) => {
                    toast.success(t.tagsPage.saved(saved.name));
                    setEditing(false);
                },
                onError: (failure) => {
                    if (failure instanceof ApiError && failure.status === 409) {
                        setError(apiErrorMessage(failure, t));
                    } else {
                        toast.error(apiErrorMessage(failure, t));
                    }
                },
            },
        );
    };

    if (editing) {
        return (
            <li>
                <form
                    onSubmit={save}
                    className="flex flex-wrap items-start gap-2"
                    noValidate
                >
                    <div className="flex min-w-40 flex-1 flex-col gap-1">
                        <Input
                            autoFocus
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            aria-label={t.tagsPage.name}
                            aria-invalid={error !== null}
                        />
                        {error && (
                            <p className="text-xs text-destructive">{error}</p>
                        )}
                    </div>
                    <Input
                        className="min-w-32 flex-1"
                        list={categoriesListId}
                        value={category}
                        placeholder={t.tagsPage.noCategory}
                        onChange={(event) => setCategory(event.target.value)}
                        aria-label={t.tagsPage.category}
                    />
                    <Button
                        type="submit"
                        size="icon"
                        disabled={update.isPending}
                        aria-label={t.tagsPage.save}
                        title={t.tagsPage.save}
                    >
                        {update.isPending ? (
                            <Loader2Icon className="animate-spin" />
                        ) : (
                            <CheckIcon />
                        )}
                    </Button>
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setEditing(false)}
                        aria-label={t.common.cancel}
                        title={t.common.cancel}
                    >
                        <XIcon />
                    </Button>
                </form>
            </li>
        );
    }

    return (
        <li className="flex items-center gap-3">
            <span className="tag-chip">{tag.name}</span>
            <span className="flex flex-1 items-center gap-3 text-xs text-muted-foreground">
                <span
                    className="inline-flex items-center gap-1"
                    title={t.tagsPage.setupCount(tag.setupCount)}
                >
                    <CookingPotIcon className="size-3.5" />
                    {tag.setupCount}
                </span>
                <span
                    className="inline-flex items-center gap-1"
                    title={t.tagsPage.ingredientCount(tag.ingredientCount)}
                >
                    <CarrotIcon className="size-3.5" />
                    {tag.ingredientCount}
                </span>
            </span>
            <Button
                size="icon-sm"
                variant="ghost"
                onClick={startEditing}
                aria-label={t.tagsPage.edit(tag.name)}
                title={t.tagsPage.edit(tag.name)}
            >
                <PencilIcon />
            </Button>
            <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => onDelete(tag)}
                aria-label={t.tagsPage.delete(tag.name)}
                title={t.tagsPage.delete(tag.name)}
            >
                <Trash2Icon />
            </Button>
        </li>
    );
};

export const TagsPage = () => {
    const { t } = useI18n();
    const { data: tags } = useSuspenseQuery(tagUsageQueryOptions());
    const remove = useDeleteTag();
    const categoriesListId = useId();
    const [query, setQuery] = useState("");
    const [creating, setCreating] = useState(false);
    const [deleting, setDeleting] = useState<TagWithUsage | null>(null);

    const needle = query.trim().toLowerCase();
    const shown = tags.filter(
        (tag) =>
            tag.name.includes(needle) ||
            (tag.categoryName?.toLowerCase().includes(needle) ?? false),
    );

    const confirmDelete = () => {
        if (!deleting) return;
        const { name } = deleting;
        remove.mutate(name, {
            onSuccess: () => {
                toast.success(t.tagsPage.deleted(name));
                setDeleting(null);
            },
            onError: (error) => toast.error(apiErrorMessage(error, t)),
        });
    };

    return (
        <article className="surface sheet mx-auto flex max-w-3xl flex-col gap-6">
            <header className="flex items-center justify-between gap-4">
                <h1 className="heading">{t.tagsPage.title}</h1>
                <Button onClick={() => setCreating(true)}>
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
            <datalist id={categoriesListId}>
                {categoriesOf(tags).map((category) => (
                    <option key={category} value={category} />
                ))}
            </datalist>
            {shown.length === 0 ? (
                <p className="eyebrow text-center">{t.tagsPage.empty}</p>
            ) : (
                groupTagsByCategory(shown).map((group) => (
                    <section key={group.category} className="form-panel">
                        <h2 className="form-panel-title">
                            {group.category === OTHER_CATEGORY
                                ? t.tagsPage.noCategory
                                : group.category}
                        </h2>
                        <ul className="flex flex-col gap-2">
                            {group.tags.map((tag) => (
                                <TagRow
                                    key={tag.name}
                                    tag={tag}
                                    categoriesListId={categoriesListId}
                                    onDelete={setDeleting}
                                />
                            ))}
                        </ul>
                    </section>
                ))
            )}
            <CreateTagDialog
                open={creating}
                onOpenChange={setCreating}
                initialName={query.trim()}
                categories={categoriesOf(tags)}
                onCreated={() => setQuery("")}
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
