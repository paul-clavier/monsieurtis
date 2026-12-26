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

export interface Deletion {
    title: string;
    detail?: string;
    action?: string;
    run: () => unknown;
}

/** Asks before something is deleted. `null` keeps it closed. */
export const ConfirmDelete = ({
    deletion,
    onClose,
}: {
    deletion: Deletion | null;
    onClose: () => void;
}) => (
    <AlertDialog
        open={deletion !== null}
        onOpenChange={(open) => !open && onClose()}
    >
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>{deletion?.title}</AlertDialogTitle>
                <AlertDialogDescription>
                    {deletion?.detail ?? "You can't undo this action."}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                    variant="destructive"
                    onClick={() => deletion?.run()}
                >
                    {deletion?.action ?? "Delete"}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
);
