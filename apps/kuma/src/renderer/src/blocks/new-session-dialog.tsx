import { useNavigation } from "#/hooks/navigation";
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import { NewSessionForm } from "./new-session-form";

export const NewSessionDialog = () => {
    const { dialog, openDialog } = useNavigation();
    const open = dialog === "new-session";
    return (
        <Dialog open={open} onOpenChange={(o) => !o && openDialog(null)}>
            <DialogContent
                aria-describedby={undefined}
                className="top-[15vh] translate-y-0 gap-3 rounded-2xl p-3 sm:max-w-3xl"
            >
                <DialogTitle className="px-2 pt-1.5 text-sm">
                    New session
                </DialogTitle>
                {open && <NewSessionForm />}
            </DialogContent>
        </Dialog>
    );
};
