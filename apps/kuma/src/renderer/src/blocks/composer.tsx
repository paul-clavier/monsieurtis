import { act, invoke, useApi } from "#/api";
import { useAttachments } from "#/hooks/use-attachments";
import type { Session } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupTextarea,
} from "@monsieurtis/ui/components/input-group";
import { cn } from "@monsieurtis/ui/lib/utils";
import { ArrowUpIcon, PaperclipIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Attachments } from "./attachments";
import { PlanBadge } from "./chatgpt";
import { MESSAGE_BOX, MESSAGE_TEXT } from "./message-box";
import { isUsable, ModelSelect, ProfileSelect } from "./profile-select";

const draftKey = (id: string) => `draft:${id}`;

export const Composer = ({ session }: { session: Session }) => {
    const { data: state } = useApi("getState");
    const { data: skills = [] } = useApi("listSkills");
    const [text, setText] = useState(
        () => localStorage.getItem(draftKey(session.id)) ?? "",
    );
    const attachments = useAttachments(session.id);
    const { files } = attachments;
    const field = useRef<HTMLTextAreaElement>(null);
    const ready = isUsable(state, session.model, session.remote);
    const busy = session.status === "running" || session.status === "waiting";

    // What was typed is still there after going to another session.
    useEffect(() => {
        if (text) localStorage.setItem(draftKey(session.id), text);
        else localStorage.removeItem(draftKey(session.id));
    }, [session.id, text]);

    const send = async () => {
        const message = text.trim();
        if (!message && files.length === 0) return;
        setText("");
        attachments.set([]);
        try {
            await invoke("sendMessage", session.id, message, files);
        } catch (error) {
            toast.error((error as Error).message);
            attachments.set(files);
            setText((typed) => typed || message);
        }
    };
    const stop = async () => {
        const stopped = await act("stopSession", session.id);
        if (stopped.ok && stopped.value.length > 0)
            setText((typed) =>
                [...stopped.value, typed].filter(Boolean).join("\n\n"),
            );
    };
    const attach = async () => {
        const large = await attachments.pick();
        if (large.length > 0 && session.remote)
            toast.error("A remote session takes files of 10 MB at most");
        // The agent can open them where they are.
        else if (large.length > 0)
            setText((typed) => [typed, ...large].filter(Boolean).join("\n"));
        field.current?.focus();
    };

    const typedSkill = /^\/([a-z0-9-]*)$/.exec(text)?.[1];
    const suggestions =
        typedSkill === undefined
            ? []
            : skills.filter((s) => s.name.startsWith(typedSkill)).slice(0, 6);
    const pick = (name: string) => {
        setText(`/${name} `);
        field.current?.focus();
    };

    return (
        <div className="relative">
            {suggestions.length > 0 && (
                <div className="absolute bottom-full mb-2 w-full rounded-xl border bg-popover p-1 shadow-lg">
                    {suggestions.map((skill) => (
                        <button
                            key={skill.name}
                            className="flex w-full gap-2 rounded-lg px-3 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
                            onClick={() => pick(skill.name)}
                        >
                            <span className="shrink-0 font-medium">
                                /{skill.name}
                            </span>
                            <span className="truncate text-muted-foreground">
                                {skill.description}
                            </span>
                        </button>
                    ))}
                </div>
            )}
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
                    placeholder="Message"
                    className={cn(MESSAGE_TEXT, "max-h-60 min-h-14")}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing) return;
                        if (e.key === "Tab" && suggestions[0]) {
                            e.preventDefault();
                            pick(suggestions[0].name);
                        }
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            if (ready) void send();
                        }
                        if (e.key === "Escape" && busy) void stop();
                    }}
                />
                <InputGroupAddon align="block-end" className="gap-1 px-2 pb-2">
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Add files"
                        onClick={() => void attach()}
                    >
                        <PaperclipIcon />
                    </Button>
                    <ProfileSelect
                        quiet
                        value={session.profileId}
                        onChange={(profileId) =>
                            void act("updateSession", session.id, { profileId })
                        }
                    />
                    <ModelSelect
                        remote={session.remote}
                        quiet
                        value={session.model}
                        onChange={(model) =>
                            void act("updateSession", session.id, { model })
                        }
                    />
                    {busy && (
                        <Button
                            size="icon-sm"
                            variant="outline"
                            className="ml-auto"
                            aria-label="Stop"
                            onClick={() => void stop()}
                        >
                            <SquareIcon className="size-3 fill-current" />
                        </Button>
                    )}
                    <Button
                        size="icon-sm"
                        className={busy ? "" : "ml-auto"}
                        aria-label="Send"
                        disabled={
                            (!text.trim() && files.length === 0) || !ready
                        }
                        onClick={() => void send()}
                    >
                        <ArrowUpIcon />
                    </Button>
                </InputGroupAddon>
            </InputGroup>
            <PlanBadge model={session.model} />
        </div>
    );
};
