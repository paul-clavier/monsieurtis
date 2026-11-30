import type { PrivateDescendantsError } from "@/api/setups";
import { isPrivateDescendantsError } from "@/api/setups";
import { useUpdateSetup } from "@/hooks/use-setup-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { Button } from "@monsieurtis/ui/components/button";
import { GlobeIcon, Loader2Icon, LockIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PublishDescendantsDialog } from "./publish-descendants-dialog";

/** Owner-only toggle between public and private. */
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
            <Button
                size="sm"
                variant="outline"
                disabled={update.isPending}
                onClick={() => save(!setup.isPublic)}
            >
                {update.isPending ? (
                    <Loader2Icon className="animate-spin" />
                ) : setup.isPublic ? (
                    <LockIcon />
                ) : (
                    <GlobeIcon />
                )}
                {setup.isPublic
                    ? t.visibility.makePrivate
                    : t.visibility.makePublic}
            </Button>
            <PublishDescendantsDialog
                error={blocked}
                pending={update.isPending}
                onPublishAll={() => save(true, true)}
                onClose={() => setBlocked(null)}
            />
        </>
    );
};
