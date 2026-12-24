import { ingredientsQueryOptions } from "@/api/ingredients";
import type { PrivateDescendantsError } from "@/api/setups";
import {
    isPrivateDescendantsError,
    setupOptionsQueryOptions,
    setupQueryOptions,
    tagsQueryOptions,
} from "@/api/setups";
import { PublishDescendantsDialog } from "@/blocks/publish-descendants-dialog";
import type { SetupFormSubmit } from "@/blocks/setup-form";
import { SetupForm } from "@/blocks/setup-form";
import { useUpdateSetup } from "@/hooks/use-setup-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import type {
    Setup,
    SetupRelations,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type {
    SetupCreateInput,
    SetupIngredientDTO,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const route = getRouteApi("/setups/$setupId_/edit");

const toFormValues = (setup: Setup & SetupRelations): SetupCreateInput => ({
    name: setup.name,
    label: setup.label,
    cookingDuration: setup.cookingDuration,
    heatingDuration: setup.heatingDuration,
    restDuration: setup.restDuration,
    capacity: setup.capacity,
    isPublic: setup.isPublic,
    isRoot: setup.isRoot,
    sourceUrl: setup.sourceUrl,
    tagNames: setup.tags.map((tag) => tag.name),
    ingredients: setup.ingredients.map((item) => ({
        ingredientId: item.ingredientId,
        quantity: item.quantity,
        unit: item.unit as SetupIngredientDTO["unit"],
    })),
    blocks: setup.blocks.map((block) =>
        block.kind === "text"
            ? { kind: "text", title: block.title, body: block.body }
            : { kind: "setup", subSetupId: block.subSetupId },
    ),
});

export const EditSetupPage = () => {
    const { setupId } = route.useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { data: setup } = useSuspenseQuery(setupQueryOptions(setupId));
    const { data: publicSetups } = useSuspenseQuery(
        setupOptionsQueryOptions("public"),
    );
    const { data: privateSetups } = useSuspenseQuery(
        setupOptionsQueryOptions("private"),
    );
    const { data: tags } = useSuspenseQuery(tagsQueryOptions("all"));
    const { data: ingredients } = useSuspenseQuery(ingredientsQueryOptions());
    const updateSetup = useUpdateSetup(setupId);
    const { t } = useI18n();
    const [blocked, setBlocked] = useState<{
        values: SetupFormSubmit;
        error: PrivateDescendantsError;
    } | null>(null);

    const back = () =>
        void navigate({ to: "/setups/$setupId", params: { setupId } });

    const onSubmit = (values: SetupFormSubmit, publishDescendants = false) => {
        const { blocks, ...setupValues } = values.setup;
        updateSetup.mutate(
            {
                ...setupValues,
                // The edit form never offers to create sub-setups.
                blocks: blocks.filter((block) => block.kind !== "newSetup"),
                publishDescendants,
            },
            {
                onSuccess: () => {
                    toast.success(t.editPage.saved(values.setup.label));
                    back();
                },
                onError: (error) => {
                    if (isPrivateDescendantsError(error)) {
                        setBlocked({ values, error });
                    } else {
                        setBlocked(null);
                        toast.error(apiErrorMessage(error, t));
                    }
                },
            },
        );
    };

    if (user?.sub !== setup.ownerId) {
        return (
            <article className="surface sheet mx-auto max-w-3xl text-center">
                <h1 className="heading">{t.editPage.notOwner}</h1>
                <Button variant="link" asChild>
                    <Link to="/setups/$setupId" params={{ setupId }}>
                        <ArrowLeftIcon />
                        {t.editPage.backTo(setup.label)}
                    </Link>
                </Button>
            </article>
        );
    }

    return (
        <article className="surface sheet mx-auto max-w-3xl">
            <header className="mb-8 text-center">
                <p className="eyebrow">{t.editPage.eyebrow}</p>
                <h1 className="heading">{setup.label}</h1>
            </header>
            <SetupForm
                mode="edit"
                setupId={setup.id}
                initialValues={toFormValues(setup)}
                publicSetups={publicSetups}
                privateSetups={privateSetups}
                tagCatalog={tags}
                ingredients={ingredients}
                submitting={updateSetup.isPending}
                onSubmit={(values) => onSubmit(values)}
                onCancel={back}
            />
            <PublishDescendantsDialog
                error={blocked?.error ?? null}
                pending={updateSetup.isPending}
                onPublishAll={() => blocked && onSubmit(blocked.values, true)}
                onClose={() => setBlocked(null)}
            />
        </article>
    );
};
