import { act } from "#/api";
import { toAddress } from "#/utils/address";
import { BROWSER_PARTITION } from "#shared/api";
import { Button } from "@monsieurtis/ui/components/button";
import { Input } from "@monsieurtis/ui/components/input";
import type { WebviewTag } from "electron";
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ExternalLinkIcon,
    RotateCwIcon,
    XIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PanelHeader } from "./panel";

const key = (id: string) => `browser:${id}`;

/** The user's own browser, beside the session: the agent doesn't use this one. */
export const BrowserPanel = ({
    sessionId,
    onClose,
}: {
    sessionId: string;
    onClose: () => void;
}) => {
    // Where the page starts. Where it goes from there is the page's to say.
    const [start, setStart] = useState(() =>
        localStorage.getItem(key(sessionId)),
    );
    const [typed, setTyped] = useState(start ?? "");
    const [page, setPage] = useState({
        back: false,
        forward: false,
        loading: false,
        error: null as string | null,
    });
    const view = useRef<WebviewTag>(null);

    useEffect(() => {
        const element = view.current;
        if (!element) return;
        const moved = () => {
            const url = element.getURL();
            setTyped(url);
            localStorage.setItem(key(sessionId), url);
            setPage((now) => ({
                ...now,
                back: element.canGoBack(),
                forward: element.canGoForward(),
            }));
        };
        const navigated = (event: Event) => {
            if (
                (event as unknown as { isMainFrame?: boolean }).isMainFrame !==
                false
            )
                moved();
        };
        const loading = () =>
            setPage((now) => ({ ...now, loading: true, error: null }));
        const loaded = () => setPage((now) => ({ ...now, loading: false }));
        const failed = (event: Event) => {
            const { errorCode, errorDescription, isMainFrame } =
                event as unknown as {
                    errorCode: number;
                    errorDescription: string;
                    isMainFrame: boolean;
                };
            // -3: the user went elsewhere before it was done.
            if (isMainFrame && errorCode !== -3)
                setPage((now) => ({ ...now, error: errorDescription }));
        };
        const events: [string, (event: Event) => void][] = [
            ["did-navigate", navigated],
            ["did-navigate-in-page", navigated],
            ["did-start-loading", loading],
            ["did-stop-loading", loaded],
            ["did-fail-load", failed],
        ];
        for (const [name, run] of events) element.addEventListener(name, run);
        return () => {
            for (const [name, run] of events)
                element.removeEventListener(name, run);
        };
    }, [sessionId, start === null]);

    const go = () => {
        const address = toAddress(typed);
        if (!address) return;
        if (view.current)
            // A page that can't be reached says so itself, in its event.
            void view.current.loadURL(address).catch(() => undefined);
        else setStart(address);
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
                    disabled={!page.back}
                    onClick={() => view.current?.goBack()}
                >
                    <ArrowLeftIcon />
                </Button>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Forward"
                    disabled={!page.forward}
                    onClick={() => view.current?.goForward()}
                >
                    <ArrowRightIcon />
                </Button>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={page.loading ? "Stop loading" : "Reload"}
                    disabled={!start}
                    onClick={() =>
                        page.loading
                            ? view.current?.stop()
                            : view.current?.reload()
                    }
                >
                    {page.loading ? <XIcon /> : <RotateCwIcon />}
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
                        autoFocus={!start}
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
                    disabled={!start}
                    onClick={() =>
                        void act("openExternal", view.current!.getURL())
                    }
                >
                    <ExternalLinkIcon />
                </Button>
            </PanelHeader>
            {page.error && (
                <p
                    role="alert"
                    className="border-b px-3 py-2 text-xs text-destructive"
                >
                    This page can’t be opened: {page.error}
                </p>
            )}
            {start && (
                <webview
                    ref={view}
                    src={start}
                    partition={BROWSER_PARTITION}
                    // Asked of the main process, which opens them in place.
                    // React only writes this one down as text.
                    allowpopups={"true" as unknown as boolean}
                    className="min-h-0 flex-1 bg-white"
                />
            )}
        </section>
    );
};
