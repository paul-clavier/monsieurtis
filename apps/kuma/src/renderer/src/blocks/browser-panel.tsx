import { act } from "#/api";
import { pageAnchor, useBrowserPages } from "#/hooks/browser-pages";
import { toAddress } from "#/utils/address";
import { Button } from "@monsieurtis/ui/components/button";
import { Input } from "@monsieurtis/ui/components/input";
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ExternalLinkIcon,
    RotateCwIcon,
    XIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { PanelHeader } from "./panel";

/** The page the user and the session's agent share, beside the session. */
export const BrowserPanel = ({
    sessionId,
    onClose,
}: {
    sessionId: string;
    onClose: () => void;
}) => {
    const { pages, open, enter, leave, view } = useBrowserPages();
    const page = pages[sessionId];
    const url = page?.url ?? null;
    const [typed, setTyped] = useState(url ?? "");
    const [shownUrl, setShownUrl] = useState(url);
    // The page moved: its address takes the place of what was typed.
    if (url !== shownUrl) {
        setShownUrl(url);
        setTyped(url ?? "");
    }

    const onEnter = useEffectEvent(enter);
    const onLeave = useEffectEvent(leave);
    useEffect(() => {
        onEnter(sessionId);
        return () => onLeave(sessionId);
    }, [sessionId]);

    const go = () => {
        const address = toAddress(typed);
        if (!address) return;
        const shown = view(sessionId);
        if (shown)
            // A page that can't be reached says so itself, in its event.
            void shown.loadURL(address).catch(() => undefined);
        else open(sessionId, address);
    };

    return (
        <section
            aria-label="Browser"
            className="flex h-full min-h-0 flex-col bg-background"
        >
            <PanelHeader label="browser" onClose={onClose}>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Back"
                    disabled={!page?.back}
                    onClick={() => view(sessionId)?.goBack()}
                >
                    <ArrowLeftIcon />
                </Button>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Forward"
                    disabled={!page?.forward}
                    onClick={() => view(sessionId)?.goForward()}
                >
                    <ArrowRightIcon />
                </Button>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={page?.loading ? "Stop loading" : "Reload"}
                    disabled={!url}
                    onClick={() =>
                        page?.loading
                            ? view(sessionId)?.stop()
                            : view(sessionId)?.reload()
                    }
                >
                    {page?.loading ? <XIcon /> : <RotateCwIcon />}
                </Button>
                <form
                    className="min-w-0 flex-1"
                    onSubmit={(e) => {
                        e.preventDefault();
                        go();
                    }}
                >
                    <Input
                        aria-label="Address"
                        placeholder="Search or enter an address"
                        autoFocus={!page}
                        spellCheck={false}
                        className="h-7 text-xs"
                        value={typed}
                        onChange={(e) => setTyped(e.target.value)}
                        onFocus={(e) => e.target.select()}
                    />
                </form>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Open in your browser"
                    disabled={!url}
                    onClick={() => void act("openExternal", url!)}
                >
                    <ExternalLinkIcon />
                </Button>
            </PanelHeader>
            {page?.error && (
                <p
                    role="alert"
                    className="border-b px-3 py-2 text-xs text-destructive"
                >
                    This page can’t be opened: {page.error}
                </p>
            )}
            {page && (
                <div
                    className="min-h-0 flex-1"
                    style={{ anchorName: pageAnchor(sessionId) }}
                />
            )}
        </section>
    );
};
