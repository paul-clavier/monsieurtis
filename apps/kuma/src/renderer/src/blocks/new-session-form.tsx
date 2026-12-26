import { act, useApi } from "#/api";
import { useNavigation } from "#/hooks/navigation";
import { useAttachments } from "#/hooks/use-attachments";
import { DEFAULT_PROFILE } from "#shared/mentions";
import { remoteModel } from "#shared/models";
import { Button } from "@monsieurtis/ui/components/button";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupTextarea,
} from "@monsieurtis/ui/components/input-group";
import { cn } from "@monsieurtis/ui/lib/utils";
import { CornerDownLeftIcon, PaperclipIcon } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Attachments } from "./attachments";
import { PlanBadge } from "./chatgpt";
import { FolderField } from "./folder-field";
import { useMentions } from "./mentions";
import { MESSAGE_BOX, MESSAGE_TEXT } from "./message-box";
import { PlaceSelect } from "./place";
import { isUsable, ModelSelect, ProfileSelect } from "./profile-select";
import { UsageRing } from "./usage";

/** Starts a session: its first message, and what it runs with. */
export const NewSessionForm = () => {
    const { go } = useNavigation();
    const { data: state } = useApi("getState");
    const [folder, setFolder] = useState<string | null>(null);
    const [profileId, setProfileId] = useState(DEFAULT_PROFILE);
    const [chosen, setModel] = useState<string | null>(null);
    const [prompt, setPrompt] = useState("");
    const [saving, setSaving] = useState(false);
    const [remote, setRemote] = useState(false);
    const model =
        remote && state
            ? remoteModel(chosen ?? state.model, state.remote)
            : chosen;
    const usable = isUsable(state, model, remote);
    const attachments = useAttachments("new");
    const field = useRef<HTMLTextAreaElement>(null);
    const mentions = useMentions({
        profileId,
        text: prompt,
        setText: setPrompt,
        field,
        below: true,
    });
    const { files } = attachments;
    const ready = (prompt.trim() !== "" || files.length > 0) && usable;

    const create = async () => {
        if (!ready || saving) return;
        setSaving(true);
        const created = await act("createSession", {
            prompt,
            files,
            folder: remote ? null : folder,
            profileId,
            model,
            remote,
        });
        setSaving(false);
        if (!created.ok) return;
        attachments.set([]);
        go({ page: "session", id: created.value });
    };
    const attach = async () => {
        const large = await attachments.pick();
        if (large.length > 0 && remote)
            toast.error("A remote session takes files of 10 MB at most");
        else if (large.length > 0)
            setPrompt((typed) => [typed, ...large].filter(Boolean).join("\n"));
    };

    return (
        <form
            className="relative"
            onSubmit={(e) => {
                e.preventDefault();
                void create();
            }}
        >
            {mentions.list}
            <InputGroup className={MESSAGE_BOX} {...attachments.handlers}>
                {files.length > 0 && (
                    <InputGroupAddon align="block-start" className="p-0">
                        <Attachments
                            files={files}
                            onRemove={attachments.remove}
                        />
                    </InputGroupAddon>
                )}
                <InputGroupTextarea
                    ref={field}
                    autoFocus
                    aria-label="Message"
                    placeholder={["What should Kuma do?", mentions.hint]
                        .filter(Boolean)
                        .join(" ")}
                    className={cn(MESSAGE_TEXT, "max-h-72 min-h-28")}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onSelect={mentions.onSelect}
                    onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing) return;
                        if (mentions.onKeyDown(e)) return;
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void create();
                        }
                    }}
                />
                <InputGroupAddon
                    align="block-end"
                    className="flex-wrap gap-1 px-2 pb-2"
                >
                    <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Add files"
                        onClick={() => void attach()}
                    >
                        <PaperclipIcon />
                    </Button>
                    <PlaceSelect quiet remote={remote} onChange={setRemote} />
                    {!remote && (
                        <FolderField
                            quiet
                            folder={folder}
                            onChange={setFolder}
                        />
                    )}
                    <ProfileSelect
                        quiet
                        value={profileId}
                        onChange={setProfileId}
                    />
                    <ModelSelect
                        quiet
                        remote={remote}
                        value={model}
                        onChange={setModel}
                    />
                    <UsageRing model={model} remote={remote} />
                    <div className="ml-auto flex gap-2">
                        {state && !usable && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => go({ page: "settings" })}
                            >
                                Sign in
                            </Button>
                        )}
                        <Button
                            type="submit"
                            size="sm"
                            disabled={!ready || saving}
                        >
                            Start <CornerDownLeftIcon />
                        </Button>
                    </div>
                </InputGroupAddon>
            </InputGroup>
            <PlanBadge model={model} />
        </form>
    );
};
