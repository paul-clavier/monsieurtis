import type { PrivateDescendantsError } from "@/api/setups";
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
import { Loader2Icon } from "lucide-react";

interface PublishDescendantsDialogProps {
    /** The rejection to explain; the dialog is open while it is set. */
    error: PrivateDescendantsError | null;
    pending: boolean;
    /** Retry the same save with `publishDescendants: true`. */
    onPublishAll: () => void;
    onClose: () => void;
}

/**
 * Shown when saving a public setup failed because some of its sub-setups
 * (at any depth) are private. Nothing is ever published implicitly: the user
 * has to press "Make all children public".
 */
export const PublishDescendantsDialog = ({
    error,
    pending,
    onPublishAll,
    onClose,
}: PublishDescendantsDialogProps) => {
    const details = error?.details;
    const own = details?.ownPrivateDescendants ?? [];
    const foreign = details?.foreignPrivateCount ?? 0;

    return (
        <AlertDialog
            open={error !== null}
            onOpenChange={(open) => !open && !pending && onClose()}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        A public setup needs public sub-setups
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        Everything a public setup is made with must be public
                        too.{" "}
                        {own.length > 0 &&
                            "These sub-setups of yours are private:"}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {own.length > 0 && (
                    <ul className="setup-links">
                        {own.map((setup) => (
                            <li key={setup.id}>{setup.label}</li>
                        ))}
                    </ul>
                )}
                {foreign > 0 && (
                    <p className="text-sm text-destructive">
                        {foreign === 1
                            ? "One private sub-setup belongs to someone else"
                            : `${foreign} private sub-setups belong to someone else`}
                        , so this setup can’t be made public. Remove{" "}
                        {foreign === 1 ? "it" : "them"} from “Made with” first.
                    </p>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>
                        {details?.canPublishAll ? "Cancel" : "Close"}
                    </AlertDialogCancel>
                    {details?.canPublishAll && (
                        <AlertDialogAction
                            disabled={pending}
                            onClick={(event) => {
                                event.preventDefault();
                                onPublishAll();
                            }}
                        >
                            {pending && (
                                <Loader2Icon className="animate-spin" />
                            )}
                            Make all children public
                        </AlertDialogAction>
                    )}
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
};
