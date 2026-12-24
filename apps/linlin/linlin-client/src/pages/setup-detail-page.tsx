import { setupDescendantsQueryOptions, setupQueryOptions } from "@/api/setups";
import { SetupMeta } from "@/blocks/components/setup-meta";
import { SetupPreview } from "@/blocks/components/setup-preview";
import { TagChips } from "@/blocks/components/tag-chips";
import { VisibilityBadge } from "@/blocks/components/visibility-badge";
import { PhotoGallery } from "@/blocks/photo-gallery";
import { VisibilityControl } from "@/blocks/visibility-control";
import { useDeleteSetup } from "@/hooks/use-setup-mutations";
import {
    apiErrorMessage,
    ingredientLabel,
    unitLabel,
    useI18n,
} from "@/i18n/i18n";
import { sumDurations } from "@/utils/format";
import { layOutSubRecipes } from "@/utils/sub-recipes";
import type {
    Setup,
    SetupRelations,
    SetupWithIngredientsAndBlocks,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { useAuth } from "@monsieurtis/ory-react";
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
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import {
    ArrowLeftIcon,
    ExternalLinkIcon,
    Loader2Icon,
    PencilIcon,
    Trash2Icon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { toast } from "sonner";

const route = getRouteApi("/setups/$setupId");

type SetupWithIngredients = Setup & Pick<SetupRelations, "ingredients">;

/** Quantities on the left, as in a recipe book. */
const BookIngredients = ({
    items,
}: {
    items: SetupWithIngredients["ingredients"];
}) => {
    const { t, lang } = useI18n();
    if (items.length === 0) return <div aria-hidden />;
    return (
        <dl className="book-ingredients" aria-label={t.detail.ingredients}>
            {items.map((item) => (
                <div key={item.ingredientId}>
                    <dt>
                        {item.quantity} {unitLabel(item.unit, t)}
                    </dt>
                    <dd>{ingredientLabel(item.ingredient, lang)}</dd>
                </div>
            ))}
        </dl>
    );
};

const BookSection = ({
    title,
    items = [],
    children,
}: {
    title: ReactNode;
    items?: SetupWithIngredients["ingredients"];
    children: ReactNode;
}) => (
    <section className="book-section">
        <BookIngredients items={items} />
        <div className="book-body">
            {title && <h2 className="book-title">{title}</h2>}
            {children}
        </div>
    </section>
);

/** A sub-recipe written out: its ingredients, then its own write-up. */
const SubRecipeSection = ({ sub }: { sub: SetupWithIngredientsAndBlocks }) => {
    const { t } = useI18n();
    const texts = sub.blocks.filter((block) => block.kind === "text");
    const nested = sub.blocks.flatMap((block) =>
        block.kind === "setup" ? [block.subSetup] : [],
    );
    return (
        <BookSection
            items={sub.ingredients}
            title={
                <Link to="/setups/$setupId" params={{ setupId: sub.id }}>
                    {sub.label}
                </Link>
            }
        >
            {nested.length > 0 && (
                <p className="book-with">
                    {t.detail.with}{" "}
                    {nested.map((setup, index) => (
                        <span key={setup.id}>
                            {index > 0 && ", "}
                            <Link
                                to="/setups/$setupId"
                                params={{ setupId: setup.id }}
                            >
                                {setup.label}
                            </Link>
                        </span>
                    ))}
                </p>
            )}
            {texts.length === 0 && (
                <p className="book-text text-muted-foreground">
                    {t.detail.noMethod}
                </p>
            )}
            {texts.map((block) => (
                <p key={block.id} className="book-text">
                    {texts.length > 1 && block.title && (
                        <span className="book-subtitle">{block.title}. </span>
                    )}
                    {block.body}
                </p>
            ))}
        </BookSection>
    );
};

/**
 * The write-up, laid out like a recipe book: each sub-recipe with its
 * ingredients alongside, text sections in between. Sub-recipes of
 * sub-recipes come first, and a sub-recipe used in several places is written
 * out once (`layOutSubRecipes`). The setup's own ingredients go alongside its
 * first text section.
 */
const BookBody = ({
    setup,
    subRecipesBefore,
}: {
    setup: SetupWithIngredients & Pick<SetupRelations, "blocks">;
    subRecipesBefore: Map<string, SetupWithIngredientsAndBlocks[]>;
}) => {
    const { t } = useI18n();
    const firstText = setup.blocks.find((block) => block.kind === "text");
    return (
        <div className="book">
            {!firstText && setup.ingredients.length > 0 && (
                <BookSection
                    title={t.detail.ingredients}
                    items={setup.ingredients}
                >
                    {null}
                </BookSection>
            )}
            {setup.blocks.map((block) =>
                block.kind === "text" ? (
                    <BookSection
                        key={block.id}
                        title={block.title}
                        items={block === firstText ? setup.ingredients : []}
                    >
                        <p className="book-text">{block.body}</p>
                    </BookSection>
                ) : (
                    (subRecipesBefore.get(block.id) ?? []).map((sub) => (
                        <SubRecipeSection key={sub.id} sub={sub} />
                    ))
                ),
            )}
            {setup.blocks.length === 0 && setup.ingredients.length === 0 && (
                <p className="book-text text-muted-foreground">
                    {t.detail.noMethod}
                </p>
            )}
        </div>
    );
};

/** "julescooking.com" for a link there; `null` for anything not http(s). */
const sourceHost = (url: string | null): string | null => {
    if (!url) return null;
    try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            return null;
        }
        return parsed.hostname.replace(/^www\./, "");
    } catch {
        return null;
    }
};

export const SetupDetailPage = () => {
    const { setupId } = route.useParams();
    const { data: setup } = useSuspenseQuery(setupQueryOptions(setupId));
    const { data: descendants } = useSuspenseQuery(
        setupDescendantsQueryOptions(setupId),
    );
    const subRecipes = layOutSubRecipes(setup.blocks, descendants);
    const { user } = useAuth();
    const isOwner = user?.sub === setup.ownerId;
    const { t } = useI18n();
    const source = sourceHost(setup.sourceUrl);
    const navigate = useNavigate();
    const remove = useDeleteSetup();
    const [deleting, setDeleting] = useState(false);
    const confirmDelete = () =>
        remove.mutate(setup.id, {
            onSuccess: () => {
                toast.success(t.detail.deleted(setup.label));
                void navigate({ to: "/" });
            },
            onError: (error) => toast.error(apiErrorMessage(error, t)),
        });

    return (
        <div className="flex flex-col gap-6">
            <Button variant="link" className="self-start px-0" asChild>
                <Link to="/">
                    <ArrowLeftIcon />
                    {t.common.backToIndex}
                </Link>
            </Button>
            <article className="surface sheet">
                <header className="flex flex-col items-center gap-4 text-center">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        {setup.isRoot && (
                            <span className="root-tag">
                                {t.detail.rootSetup}
                            </span>
                        )}
                        {isOwner ? (
                            <VisibilityControl setup={setup} />
                        ) : (
                            <VisibilityBadge setup={setup} />
                        )}
                        {isOwner && (
                            <Button size="sm" variant="outline" asChild>
                                <Link
                                    to="/setups/$setupId/edit"
                                    params={{ setupId: setup.id }}
                                >
                                    <PencilIcon />
                                    {t.detail.edit}
                                </Link>
                            </Button>
                        )}
                        {isOwner && (
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setDeleting(true)}
                            >
                                <Trash2Icon />
                                {t.detail.delete}
                            </Button>
                        )}
                    </div>
                    <h1 className="heading">{setup.label}</h1>
                    <p className="font-mono text-xs text-muted-foreground">
                        {setup.name}
                    </p>
                    {source && setup.sourceUrl && (
                        <a
                            href={setup.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline"
                        >
                            {t.detail.sourceFrom(source)}
                            <ExternalLinkIcon className="size-3.5" />
                        </a>
                    )}
                    <SetupMeta
                        setup={{
                            ...sumDurations([setup, ...subRecipes.all]),
                            capacity: setup.capacity,
                        }}
                        withSubRecipes={subRecipes.all.length > 0}
                        componentCount={setup.subSetups.length}
                        className="justify-center"
                    />
                    {setup.tags.length > 0 && (
                        <TagChips
                            tags={setup.tags}
                            variant="nested"
                            linked
                            className="mx-auto w-fit"
                        />
                    )}
                </header>

                <div className="mt-10 flex flex-col gap-10">
                    <BookBody
                        setup={setup}
                        subRecipesBefore={subRecipes.before}
                    />
                    <PhotoGallery
                        setupId={setup.id}
                        label={setup.label}
                        photos={setup.photos}
                        isPrivate={!setup.isPublic}
                        editable={isOwner}
                    />
                </div>
                {setup.parentSetups.length > 0 && (
                    <section className="mt-10">
                        <h2 className="form-section-title">
                            {t.detail.usedIn}
                        </h2>
                        <div className="setup-previews">
                            {setup.parentSetups.map((parent) => (
                                <SetupPreview key={parent.id} setup={parent} />
                            ))}
                        </div>
                    </section>
                )}
            </article>
            <AlertDialog
                open={deleting}
                onOpenChange={(open) => !remove.isPending && setDeleting(open)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t.detail.deleteTitle(setup.label)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t.detail.deleteDescription}
                            {setup.parentSetups.length > 0 &&
                                ` ${t.detail.deleteUsedIn(
                                    setup.parentSetups
                                        .map((parent) => parent.label)
                                        .join(", "),
                                )}`}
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
                            {t.detail.delete}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};
