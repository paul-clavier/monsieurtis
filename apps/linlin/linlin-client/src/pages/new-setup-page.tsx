import { ingredientsQueryOptions } from "@/api/ingredients";
import type { PrivateDescendantsError } from "@/api/setups";
import {
    isPrivateDescendantsError,
    setupOptionsQueryOptions,
    tagsQueryOptions,
} from "@/api/setups";
import { PublishDescendantsDialog } from "@/blocks/publish-descendants-dialog";
import type { SetupFormSubmit } from "@/blocks/setup-form";
import { SetupForm } from "@/blocks/setup-form";
import { useCreateSetup } from "@/hooks/use-setup-mutations";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

export const NewSetupPage = () => {
    const navigate = useNavigate();
    const router = useRouter();
    const { data: publicSetups } = useSuspenseQuery(
        setupOptionsQueryOptions("public"),
    );
    const { data: privateSetups } = useSuspenseQuery(
        setupOptionsQueryOptions("private"),
    );
    const { data: tags } = useSuspenseQuery(tagsQueryOptions("all"));
    const { data: ingredients } = useSuspenseQuery(ingredientsQueryOptions());
    const createSetup = useCreateSetup();
    const [blocked, setBlocked] = useState<{
        values: SetupFormSubmit;
        error: PrivateDescendantsError;
    } | null>(null);

    const onSubmit = (values: SetupFormSubmit, publishDescendants = false) =>
        createSetup.mutate(
            { ...values, publishDescendants },
            {
                onSuccess: ({ id, failedPhotos }) => {
                    if (failedPhotos.length > 0) {
                        toast.warning(
                            `Saved, but ${failedPhotos.length} photo(s) could not be uploaded`,
                        );
                    } else {
                        toast.success(`${values.setup.label} is in the book`);
                    }
                    void navigate({
                        to: "/setups/$setupId",
                        params: { setupId: id },
                    });
                },
                onError: (error) => {
                    if (isPrivateDescendantsError(error)) {
                        setBlocked({ values, error });
                    } else {
                        setBlocked(null);
                        toast.error(error.message);
                    }
                },
            },
        );

    return (
        <article className="surface sheet mx-auto max-w-3xl">
            <header className="mb-8 text-center">
                <p className="eyebrow">New</p>
                <h1 className="heading">Add a setup</h1>
            </header>
            <SetupForm
                publicSetups={publicSetups}
                privateSetups={privateSetups}
                tags={tags}
                ingredients={ingredients}
                submitting={createSetup.isPending}
                onSubmit={(values) => onSubmit(values)}
                onCancel={() => router.history.back()}
            />
            <PublishDescendantsDialog
                error={blocked?.error ?? null}
                pending={createSetup.isPending}
                onPublishAll={() => blocked && onSubmit(blocked.values, true)}
                onClose={() => setBlocked(null)}
            />
        </article>
    );
};
