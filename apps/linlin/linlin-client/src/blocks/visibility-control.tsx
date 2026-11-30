import type { PrivateDescendantsError } from "@/api/setups";
import { isPrivateDescendantsError } from "@/api/setups";
import { useUpdateSetup } from "@/hooks/use-setup-mutations";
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
                            ? `${setup.label} is now public`
                            : `${setup.label} is now private`,
                    );
                },
                onError: (error) => {
                    if (isPrivateDescendantsError(error)) setBlocked(error);
                    else toast.error(error.message);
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
                {setup.isPublic ? "Make private" : "Make public"}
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
