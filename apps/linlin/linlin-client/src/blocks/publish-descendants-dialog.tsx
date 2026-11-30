import type { PrivateDescendantsError } from "@/api/setups";
import { useI18n } from "@/i18n/i18n";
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
    const { t } = useI18n();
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
                    <AlertDialogTitle>{t.publishDialog.title}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {t.publishDialog.description}{" "}
                        {own.length > 0 && t.publishDialog.ownList}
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
                        {t.publishDialog.foreign(foreign)}
                    </p>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>
                        {details?.canPublishAll
                            ? t.common.cancel
                            : t.common.close}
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
                            {t.publishDialog.publishAll}
                        </AlertDialogAction>
                    )}
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
};
