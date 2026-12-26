import { invoke } from "#/api";
import { BROWSER_PARTITION } from "#shared/api";
import type { WebviewTag } from "electron";
import type { ReactNode } from "react";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { keepPanelOpen } from "./use-panels";

export interface BrowserPage {
    /** Where it starts. Where it goes from there is the page's to say. */
    start: string;
    /** An agent opened it: it goes on when its panel isn't shown. */
    agent: boolean;
    url: string | null;
    back: boolean;
    forward: boolean;
    loading: boolean;
    error: string | null;
}

interface BrowserPages {
    pages: Record<string, BrowserPage>;
    open: (sessionId: string, url: string) => void;
    /** The panel is there: it finds the page it had. */
    enter: (sessionId: string) => void;
    /** The panel is gone: so is its page, unless an agent uses it. */
    leave: (sessionId: string) => void;
    /** What moves the page: null when there is none. */
    view: (sessionId: string) => WebviewTag | null;
}

const EMPTY = "about:blank";
const Context = createContext<BrowserPages | null>(null);

/** What the panel calls the place of its page. */
export const pageAnchor = (sessionId: string) => `--browser-${sessionId}`;

const addressKey = (sessionId: string) => `browser:${sessionId}`;

/**
 * The pages of the browser panels. They are kept here and not in the panels: an
 * agent goes on with its page while the user looks at another session.
 */
export const BrowserPagesProvider = ({ children }: { children: ReactNode }) => {
    const [pages, setPages] = useState<Record<string, BrowserPage>>({});
    const views = useRef(new Map<string, WebviewTag>());

    const change = useCallback(
        (id: string, next: Partial<BrowserPage>) =>
            setPages((all) =>
                all[id] ? { ...all, [id]: { ...all[id], ...next } } : all,
            ),
        [],
    );
    const add = useCallback(
        (id: string, start: string, agent: boolean) =>
            setPages((all) => ({
                ...all,
                [id]: all[id]
                    ? { ...all[id], agent: all[id].agent || agent }
                    : {
                          start,
                          agent,
                          url: null,
                          back: false,
                          forward: false,
                          loading: false,
                          error: null,
                      },
            })),
        [],
    );
    const remove = useCallback(
        (id: string, evenAgents: boolean) =>
            setPages((all) => {
                if (!all[id] || (all[id].agent && !evenAgents)) return all;
                const { [id]: _, ...rest } = all;
                return rest;
            }),
        [],
    );

    useEffect(
        () =>
            window.kuma.onPush((message) => {
                if (message.type !== "browser") return;
                const { sessionId, open } = message;
                if (!open) return remove(sessionId, true);
                keepPanelOpen(sessionId, "browser");
                add(sessionId, EMPTY, true);
            }),
        [add, remove],
    );

    const value = useMemo<BrowserPages>(
        () => ({
            pages,
            open: (id, url) => add(id, url, false),
            enter: (id) => {
                const last = localStorage.getItem(addressKey(id));
                if (last) add(id, last, false);
            },
            leave: (id) => remove(id, false),
            view: (id) => views.current.get(id) ?? null,
        }),
        [pages, add, remove],
    );
    return (
        <Context value={value}>
            {children}
            {Object.entries(pages).map(([id, page]) => (
                <PageView
                    key={id}
                    sessionId={id}
                    start={page.start}
                    views={views.current}
                    onChange={change}
                />
            ))}
        </Context>
    );
};

export const useBrowserPages = (): BrowserPages => {
    const value = useContext(Context);
    if (!value) throw new Error("No BrowserPagesProvider");
    return value;
};

const PageView = ({
    sessionId,
    start,
    views,
    onChange,
}: {
    sessionId: string;
    start: string;
    views: Map<string, WebviewTag>;
    onChange: (sessionId: string, next: Partial<BrowserPage>) => void;
}) => {
    const view = useRef<WebviewTag>(null);

    useEffect(() => {
        const element = view.current;
        if (!element) return;
        const change = (next: Partial<BrowserPage>) =>
            onChange(sessionId, next);
        const ready = () =>
            void invoke(
                "attachBrowser",
                sessionId,
                element.getWebContentsId(),
            ).catch(() => undefined);
        const moved = () => {
            const url = element.getURL();
            if (!/^https?:/i.test(url)) return;
            localStorage.setItem(addressKey(sessionId), url);
            change({
                url,
                back: element.canGoBack(),
                forward: element.canGoForward(),
            });
        };
        const navigated = (event: Event) => {
            if (
                (event as unknown as { isMainFrame?: boolean }).isMainFrame !==
                false
            )
                moved();
        };
        const loading = () => change({ loading: true, error: null });
        const loaded = () => change({ loading: false });
        const failed = (event: Event) => {
            const { errorCode, errorDescription, isMainFrame } =
                event as unknown as {
                    errorCode: number;
                    errorDescription: string;
                    isMainFrame: boolean;
                };
            // -3: it went elsewhere before it was done.
            if (isMainFrame && errorCode !== -3)
                change({ error: errorDescription });
        };
        const events: [string, (event: Event) => void][] = [
            ["dom-ready", ready],
            ["did-navigate", navigated],
            ["did-navigate-in-page", navigated],
            ["did-start-loading", loading],
            ["did-stop-loading", loaded],
            ["did-fail-load", failed],
        ];
        for (const [name, run] of events) element.addEventListener(name, run);
        views.set(sessionId, element);
        return () => {
            views.delete(sessionId);
            for (const [name, run] of events)
                element.removeEventListener(name, run);
        };
    }, [sessionId, views, onChange]);

    const anchor = pageAnchor(sessionId);
    return (
        <webview
            ref={view}
            src={start}
            partition={BROWSER_PARTITION}
            // Asked of the main process, which opens them in place.
            // React only writes this one down as text.
            allowpopups={"true" as unknown as boolean}
            className="fixed bg-white"
            // Over its panel, or out of sight when that isn't there: moved in
            // the document, or not displayed, it would start again.
            style={{
                top: `anchor(${anchor} top, 0px)`,
                left: `anchor(${anchor} left, -10000px)`,
                width: `anchor-size(${anchor} width, 1024px)`,
                height: `anchor-size(${anchor} height, 768px)`,
            }}
        />
    );
};
