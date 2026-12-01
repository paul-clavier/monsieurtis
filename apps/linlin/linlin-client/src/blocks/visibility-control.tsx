import type { PrivateDescendantsError } from "@/api/setups";
import { isPrivateDescendantsError } from "@/api/setups";
import { useUpdateSetup } from "@/hooks/use-setup-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { useState } from "react";
import { toast } from "sonner";
import { VisibilityToggle } from "./components/visibility-toggle";
import { PublishDescendantsDialog } from "./publish-descendants-dialog";

/** Owner-only switch between public and private, saved on change. */
export const VisibilityControl = ({
    setup,
}: {
    setup: Pick<Setup, "id" | "label" | "isPublic">;
}) => {
    const update = useUpdateSetup(setup.id);
    const { t } = useI18n();
    const [blocked, setBlocked] = useState<PrivateDescendantsError | null>(
        null,
    );

    const save = (isPublic: boolean, publishDescendants = false) =>
        update.mutate(
            { isPublic, publishDescendants },
            {
                onSuccess: () => {
                    setBlocked(null);
                    toast.success(
                        isPublic
                            ? t.visibility.nowPublic(setup.label)
                            : t.visibility.nowPrivate(setup.label),
                    );
                },
                onError: (error) => {
                    if (isPrivateDescendantsError(error)) setBlocked(error);
                    else toast.error(apiErrorMessage(error, t));
                },
            },
        );

    return (
        <>
            <VisibilityToggle
                isPublic={setup.isPublic}
                pending={update.isPending}
                onChange={(isPublic) => save(isPublic)}
            />
            <PublishDescendantsDialog
                error={blocked}
                pending={update.isPending}
                onPublishAll={() => save(true, true)}
                onClose={() => setBlocked(null)}
            />
        </>
    );
};
