import { act, useApi } from "#/api";
import { useNavigation } from "#/hooks/navigation";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import { Kbd } from "@monsieurtis/ui/components/kbd";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { useState } from "react";
import { FolderField } from "./folder-field";
import { ModelSelect, ProfileSelect } from "./profile-select";

export const NewSessionDialog = () => {
    const { dialog, openDialog } = useNavigation();
    const open = dialog === "new-session";
    return (
        <Dialog open={open} onOpenChange={(o) => !o && openDialog(null)}>
            <DialogContent
                aria-describedby={undefined}
                className="sm:max-w-2xl"
            >
                {open && <NewSessionForm />}
            </DialogContent>
        </Dialog>
    );
};

const NewSessionForm = () => {
    const { go } = useNavigation();
    const { data: state } = useApi("getState");
    const [folder, setFolder] = useState<string | null>(null);
    const [profileId, setProfileId] = useState("default");
    const [model, setModel] = useState<string | null>(null);
    const [prompt, setPrompt] = useState("");
    const [saving, setSaving] = useState(false);
    const ready = prompt.trim() !== "" && state?.hasGroqKey;

    const create = async () => {
        if (!ready || saving) return;
        setSaving(true);
        const created = await act("createSession", {
            prompt,
            folder,
            profileId,
            model,
        });
        setSaving(false);
        if (created.ok) go({ page: "session", id: created.value });
    };

    return (
        <form
            className="flex min-w-0 flex-col gap-4"
            onSubmit={(e) => {
                e.preventDefault();
                void create();
            }}
        >
            <DialogHeader>
                <DialogTitle>New session</DialogTitle>
            </DialogHeader>
            <Textarea
                autoFocus
                aria-label="Message"
                placeholder="What should Kuma do?"
                className="max-h-80 min-h-32"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void create();
                    }
                }}
            />
            <div className="flex flex-wrap items-center gap-2">
                <FolderField folder={folder} onChange={setFolder} />
                <ProfileSelect value={profileId} onChange={setProfileId} />
                <ModelSelect value={model} onChange={setModel} />
                <div className="ml-auto flex gap-2">
                    {!state?.hasGroqKey && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => go({ page: "settings" })}
                        >
                            Add Groq key
                        </Button>
                    )}
                    <Button type="submit" disabled={!ready || saving}>
                        Start <Kbd>↵</Kbd>
                    </Button>
                </div>
            </div>
        </form>
    );
};
