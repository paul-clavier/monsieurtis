import { useCanEditCatalog } from "@/api/auth";
import type { IngredientWithTagsAndUsage } from "@/api/ingredients";
import { ingredientUsageQueryOptions } from "@/api/ingredients";
import { tagsQueryOptions } from "@/api/setups";
import { IngredientDialog } from "@/blocks/components/ingredient-dialog";
import { useDeleteIngredient } from "@/hooks/use-catalog-mutations";
import {
    apiErrorMessage,
    ingredientLabel,
    unitLabel,
    useI18n,
} from "@/i18n/i18n";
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
import {
    InputGroup,
    InputGroupAddon,
    InputGroupInput,
} from "@monsieurtis/ui/components/input-group";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
    CookingPotIcon,
    Loader2Icon,
    PlusIcon,
    SearchIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Row = IngredientWithTagsAndUsage;

/** Lowercase, without accents: "Crème" is found with "creme". */
const fold = (text: string) =>
    text
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();

const matches = (ingredient: Row, needle: string) =>
    [
        ingredient.label,
        ingredient.labelFr ?? "",
        ingredient.name,
        ...ingredient.tags.map((tag) => tag.name),
    ].some((text) => fold(text).includes(needle));

type DialogState = { mode: "create" } | { mode: "edit"; ingredient: Row };

export const IngredientsPage = () => {
    const { t, lang } = useI18n();
    const { data } = useSuspenseQuery(ingredientUsageQueryOptions());
    const { data: tagCatalog } = useSuspenseQuery(tagsQueryOptions("all"));
    const canEdit = useCanEditCatalog();
    const remove = useDeleteIngredient();
    const [query, setQuery] = useState("");
    const [dialog, setDialog] = useState<DialogState | null>(null);
    const [deleting, setDeleting] = useState<Row | null>(null);

    const needle = fold(query.trim());
    const collator = new Intl.Collator(lang);
    const shown = data
        .filter((ingredient) => !needle || matches(ingredient, needle))
        .sort((a, b) =>
            collator.compare(
                ingredientLabel(a, lang),
                ingredientLabel(b, lang),
            ),
        );

    const confirmDelete = () => {
        if (!deleting) return;
        const label = ingredientLabel(deleting, lang);
        remove.mutate(deleting.id, {
            onSuccess: () => {
                toast.success(t.ingredientsPage.deleted(label));
                setDeleting(null);
            },
            onError: (error) => toast.error(apiErrorMessage(error, t)),
        });
    };

    const deletingLabel = deleting ? ingredientLabel(deleting, lang) : "";
    const inUse = deleting !== null && deleting.setupCount > 0;

    return (
        <article className="surface sheet mx-auto flex max-w-3xl flex-col gap-6">
            <header className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="heading">{t.ingredientsPage.title}</h1>
                    <p className="eyebrow">
                        {t.ingredientsPage.count(data.length)}
                    </p>
                </div>
                <Button onClick={() => setDialog({ mode: "create" })}>
                    <PlusIcon />
                    {t.ingredientsPage.new}
                </Button>
            </header>
            <InputGroup>
                <InputGroupAddon>
                    <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t.ingredientsPage.search}
                    aria-label={t.ingredientsPage.search}
                />
            </InputGroup>
            {shown.length === 0 ? (
                <p className="eyebrow text-center">{t.ingredientsPage.empty}</p>
            ) : (
                <ul className="pantry-list">
                    {shown.map((ingredient) => {
                        const label = ingredientLabel(ingredient, lang);
                        const other =
                            lang === "fr"
                                ? ingredient.label
                                : ingredient.labelFr;
                        return (
                            <li key={ingredient.id}>
                                <button
                                    type="button"
                                    className="pantry-row"
                                    disabled={!canEdit}
                                    onClick={() =>
                                        setDialog({ mode: "edit", ingredient })
                                    }
                                    aria-label={
                                        canEdit
                                            ? t.ingredientsPage.edit(label)
                                            : undefined
                                    }
                                >
                                    <span className="pantry-row-names">
                                        <span className="font-medium">
                                            {label}
                                        </span>
                                        {other && other !== label && (
                                            <span className="text-muted-foreground">
                                                {other}
                                            </span>
                                        )}
                                        {ingredient.defaultUnit && (
                                            <span className="pantry-row-unit">
                                                {unitLabel(
                                                    ingredient.defaultUnit,
                                                    t,
                                                )}
                                            </span>
                                        )}
                                    </span>
                                    {ingredient.tags.length > 0 && (
                                        <span className="pantry-row-tags">
                                            {ingredient.tags.map((tag) => (
                                                <span
                                                    key={tag.name}
                                                    className="tag-chip"
                                                >
                                                    {tag.name}
                                                </span>
                                            ))}
                                        </span>
                                    )}
                                    <span
                                        className="pantry-row-count"
                                        title={t.ingredientsPage.setupCount(
                                            ingredient.setupCount,
                                        )}
                                    >
                                        <CookingPotIcon />
                                        {ingredient.setupCount}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
            <IngredientDialog
                open={dialog !== null}
                onOpenChange={(open) => !open && setDialog(null)}
                ingredient={
                    dialog?.mode === "edit" ? dialog.ingredient : undefined
                }
                initialLabel={dialog?.mode === "create" ? query.trim() : ""}
                tagCatalog={tagCatalog}
                onSaved={() => setQuery("")}
                onDelete={
                    dialog?.mode === "edit"
                        ? () => {
                              setDeleting(dialog.ingredient);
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
                            {inUse
                                ? t.ingredientsPage.inUseTitle(deletingLabel)
                                : t.ingredientsPage.deleteTitle(deletingLabel)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {inUse
                                ? t.ingredientsPage.inUseDescription(
                                      deleting.setupCount,
                                  )
                                : t.ingredientsPage.deleteDescription}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={remove.isPending}>
                            {inUse ? t.common.close : t.common.cancel}
                        </AlertDialogCancel>
                        {!inUse && (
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
                                {t.ingredientsPage.deleteConfirm}
                            </AlertDialogAction>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </article>
    );
};
