import { act, invoke, useApi } from "#/api";
import type { Session } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupTextarea,
} from "@monsieurtis/ui/components/input-group";
import { ArrowUpIcon, PaperclipIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ModelSelect, ProfileSelect } from "./profile-select";

const draftKey = (id: string) => `draft:${id}`;

export const Composer = ({ session }: { session: Session }) => {
    const { data: state } = useApi("getState");
    const { data: skills = [] } = useApi("listSkills");
    const [text, setText] = useState(
        () => localStorage.getItem(draftKey(session.id)) ?? "",
    );
    const field = useRef<HTMLTextAreaElement>(null);
    const busy = session.status === "running" || session.status === "waiting";

    // What was typed is still there after going to another session.
    useEffect(() => {
        if (text) localStorage.setItem(draftKey(session.id), text);
        else localStorage.removeItem(draftKey(session.id));
    }, [session.id, text]);

    const send = async () => {
        const message = text.trim();
        if (!message) return;
        setText("");
        try {
            await invoke("sendMessage", session.id, message);
        } catch (error) {
            toast.error((error as Error).message);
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
        const picked = await act("pickFiles");
        if (!picked.ok || picked.value.length === 0) return;
        setText((typed) => [typed, ...picked.value].filter(Boolean).join("\n"));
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
                <div className="absolute bottom-full mb-2 w-full rounded-md border bg-popover p-1 shadow-md">
                    {suggestions.map((skill) => (
                        <button
                            key={skill.name}
                            className="flex w-full gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                            onClick={() => pick(skill.name)}
                        >
                            <span className="shrink-0">/{skill.name}</span>
                            <span className="truncate text-muted-foreground">
                                {skill.description}
                            </span>
                        </button>
                    ))}
                </div>
            )}
            <InputGroup>
                <InputGroupTextarea
                    ref={field}
                    autoFocus
                    aria-label="Message"
                    placeholder="Message"
                    className="max-h-60 min-h-12"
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
                            if (state?.hasGroqKey) void send();
                        }
                        if (e.key === "Escape" && busy) void stop();
                    }}
                />
                <InputGroupAddon align="block-end">
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Add files"
                        onClick={() => void attach()}
                    >
                        <PaperclipIcon />
                    </Button>
                    <ProfileSelect
                        value={session.profileId}
                        onChange={(profileId) =>
                            void act("updateSession", session.id, { profileId })
                        }
                    />
                    <ModelSelect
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
                            <SquareIcon />
                        </Button>
                    )}
                    <Button
                        size="icon-sm"
                        className={busy ? "" : "ml-auto"}
                        aria-label="Send"
                        disabled={!text.trim() || !state?.hasGroqKey}
                        onClick={() => void send()}
                    >
                        <ArrowUpIcon />
                    </Button>
                </InputGroupAddon>
            </InputGroup>
        </div>
    );
};
