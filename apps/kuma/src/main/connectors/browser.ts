/**
 * What an agent does in the browser panel of its session: the page the user
 * sees there, with the sign-ins they have in it.
 */
import type { WebContents } from "electron";
import type { HostedConnector } from "./types";
import { objectSchema, text } from "./types";

/** Where the pages are. */
export interface Pages {
    current: (sessionId: string) => WebContents | undefined;
    open: (sessionId: string) => Promise<WebContents>;
}

const MAX_TEXT = 20_000;
const ACTION_TIMEOUT_MS = 10_000;
const NAVIGATION_TIMEOUT_MS = 30_000;
/** What a page gets to react to a click before it is read. */
const SETTLE_MS = 1200;

interface PageContent {
    title: string;
    url: string;
    text: string;
    controls: string[];
}

/** What a control is called, as JavaScript that runs in the page. */
const LABEL_OF = `((e) => (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.name || e.title || '').trim().replace(/\\s+/g, ' ').slice(0, 80))`;

/** Reads a page as text, and numbers what can be clicked or filled in. */
const READ_PAGE = `(() => {
    const shown = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden";
    };
    const controls = [];
    document.querySelectorAll('[data-kuma]').forEach((e) => e.removeAttribute('data-kuma'));
    for (const e of document.querySelectorAll('a[href], button, input, textarea, select, [role=button], [role=link], [contenteditable=true]')) {
        if (!shown(e) || controls.length >= 150) continue;
        const label = ${LABEL_OF}(e);
        if (!label) continue;
        e.setAttribute('data-kuma', String(controls.length + 1));
        controls.push('[' + (controls.length + 1) + '] ' + (e.getAttribute('role') || e.tagName.toLowerCase()) + ' ' + label);
    }
    return { title: document.title, url: location.href, text: document.body ? document.body.innerText : '', controls };
})()`;

/** Brings a control into view, and says where to click it. */
const PLACE_OF = (selector: string) => `(() => {
    const e = document.querySelector('${selector}');
    if (!e) return null;
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = e.getClientRects()[0] ?? e.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    // One in a shadow root answers with its host.
    const free = top && (e.contains(top) || top.contains(e) || e.labels && [...e.labels].some((l) => l.contains(top)));
    return { x, y, free: Boolean(free) };
})()`;

/** Puts the cursor in a field, with all that is in it selected. */
const SELECT_ALL = (selector: string) => `(() => {
    const e = document.querySelector('${selector}');
    if (!e) return false;
    e.focus();
    if (typeof e.select === 'function') e.select();
    else if (e.isContentEditable) getSelection().selectAllChildren(e);
    else return false;
    return true;
})()`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A page may never answer: one that shows an alert, for instance. */
const within = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
    let timer: NodeJS.Timeout | undefined;
    try {
        return await Promise.race([
            promise,
            new Promise<never>((_resolve, reject) => {
                timer = setTimeout(
                    () => reject(new Error("The page doesn't answer")),
                    ms,
                );
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
};

const evaluate = <T>(page: WebContents, code: string): Promise<T> =>
    within(
        page.mainFrame.executeJavaScript(code) as Promise<T>,
        ACTION_TIMEOUT_MS,
    );

/** The browser's own input: a page can't tell it from the user's. */
const input = async (
    page: WebContents,
    method: string,
    params: Record<string, unknown>,
) => {
    if (!page.debugger.isAttached()) {
        page.debugger.attach("1.3");
        // It answers as if it was in front, whatever the user looks at.
        await page.debugger.sendCommand("Emulation.setFocusEmulationEnabled", {
            enabled: true,
        });
    }
    await within(page.debugger.sendCommand(method, params), ACTION_TIMEOUT_MS);
};

const click = async (page: WebContents, selector: string) => {
    const place = await evaluate<{
        x: number;
        y: number;
        free: boolean;
    } | null>(page, PLACE_OF(selector));
    if (!place) throw new Error("This control is gone. Read the page again.");
    if (!place.free)
        throw new Error(
            "Something covers this control, like a banner to close first.",
        );
    const { x, y } = place;
    const mouse = (type: string, buttons: number) =>
        input(page, "Input.dispatchMouseEvent", {
            type,
            x,
            y,
            buttons,
            button: type === "mouseMoved" ? "none" : "left",
            clickCount: type === "mouseMoved" ? 0 : 1,
        });
    await mouse("mouseMoved", 0);
    await mouse("mousePressed", 1);
    await mouse("mouseReleased", 0);
};

const type = async (
    page: WebContents,
    selector: string,
    value: string,
    submit: boolean,
) => {
    if (!(await evaluate<boolean>(page, SELECT_ALL(selector))))
        throw new Error("Nothing can be typed in this control");
    const key = (event: string, name: string, code: number, typed?: string) =>
        input(page, "Input.dispatchKeyEvent", {
            type: event,
            key: name,
            code: name,
            windowsVirtualKeyCode: code,
            ...(typed ? { text: typed } : {}),
        });
    if (value) await input(page, "Input.insertText", { text: value });
    else {
        await key("rawKeyDown", "Backspace", 8);
        await key("keyUp", "Backspace", 8);
    }
    if (!submit) return;
    await key("keyDown", "Enter", 13, "\r");
    await key("keyUp", "Enter", 13);
};

export class BrowserConnector {
    constructor(private readonly pages: Pages) {}

    build(): HostedConnector {
        const read = { grants: ["read"], grantFor: () => "read" };
        const act = { grants: ["act"], grantFor: () => "act" };
        return {
            info: {
                id: "browser",
                type: "builtin",
                name: "Browser",
                description: "The panel beside the session, signed in as you",
                status: "ready",
                detail: null,
                removable: false,
                tools: [
                    {
                        name: "read",
                        label: "Read pages",
                        description: "Open pages and read them",
                        access: "read",
                        defaultMode: "on",
                    },
                    {
                        name: "act",
                        label: "Click and type",
                        description: "Act on a page, signed in as you",
                        access: "write",
                        defaultMode: "ask",
                    },
                ],
            },
            tools: [
                {
                    ...read,
                    name: "browser_open",
                    label: "Open page",
                    description:
                        "Open a web page in the browser panel the user has beside this session, and read it: its text, and its numbered links, buttons and fields.",
                    parameters: objectSchema(
                        { url: text("An http or https address") },
                        ["url"],
                    ),
                    describe: (args) => String(args.url),
                    run: async (args, { session }) => {
                        const url = new URL(String(args.url));
                        if (!/^https?:$/.test(url.protocol))
                            throw new Error("Only web pages can be opened");
                        const page = await this.pages.open(session.id);
                        await this.go(page, url.href);
                        return this.read(page);
                    },
                },
                {
                    ...read,
                    name: "browser_read",
                    label: "Read page",
                    description:
                        "Read the page that is open in the browser panel, by you or by the user.",
                    parameters: objectSchema({}),
                    describe: () => "",
                    run: (_args, { session }) =>
                        this.read(this.current(session.id)),
                },
                {
                    ...act,
                    name: "browser_click",
                    label: "Click",
                    description:
                        "Click a numbered link, button or field of the open page, then read the page.",
                    parameters: objectSchema(
                        {
                            control: {
                                type: "integer",
                                description: "Its number on the page",
                            },
                            label: text("Its label, exactly as listed"),
                        },
                        ["control", "label"],
                    ),
                    describe: (args, { id }) =>
                        `Click: ${String(args.label)}\n${this.address(id)}`,
                    run: (args, { session }) =>
                        this.act(session.id, args, click),
                },
                {
                    ...act,
                    name: "browser_type",
                    label: "Type",
                    description:
                        "Fill in a numbered field of the open page, then read the page. `submit` presses Enter after.",
                    parameters: objectSchema(
                        {
                            control: {
                                type: "integer",
                                description: "Its number on the page",
                            },
                            label: text("Its label, exactly as listed"),
                            text: text("What to type"),
                            submit: { type: "boolean" },
                        },
                        ["control", "label", "text"],
                    ),
                    describe: (args, { id }) =>
                        `Type in ${String(args.label)}: ${String(args.text)}${args.submit ? "\nThen press Enter" : ""}\n${this.address(id)}`,
                    run: (args, { session }) =>
                        this.act(session.id, args, (page, control) =>
                            type(
                                page,
                                control,
                                String(args.text),
                                args.submit === true,
                            ),
                        ),
                },
            ],
        };
    }

    private async go(page: WebContents, url: string) {
        // There is nothing to go back to before the first page.
        if (page.getURL() === "about:blank")
            page.once("did-navigate", () => page.navigationHistory.clear());
        const loaded = page.loadURL(url).catch((error: Error) => {
            // It went on to another address by itself.
            if (!error.message.includes("ERR_ABORTED")) throw error;
        });
        // A page can be read long before its last image is there.
        const shown = new Promise<void>((resolve) =>
            page.once("dom-ready", () => resolve()),
        );
        const failures: Error[] = [];
        loaded.catch((error: Error) => failures.push(error));
        await within(Promise.race([loaded, shown]), NAVIGATION_TIMEOUT_MS);
        await wait(SETTLE_MS);
        // The page that says so was shown first.
        if (failures[0]) throw failures[0];
    }

    private current(sessionId: string): WebContents {
        const page = this.pages.current(sessionId);
        if (!page) throw new Error("No page is open. Use browser_open first.");
        return page;
    }

    private address(sessionId: string): string {
        return this.pages.current(sessionId)?.getURL() ?? "";
    }

    private async act(
        sessionId: string,
        args: Record<string, unknown>,
        run: (page: WebContents, selector: string) => Promise<void>,
    ): Promise<string> {
        const page = this.current(sessionId);
        const selector = `[data-kuma="${Math.trunc(Number(args.control))}"]`;
        // The label is what the user approved: it has to be this control's.
        const label = await evaluate<string | null>(
            page,
            `((e) => e && ${LABEL_OF}(e))(document.querySelector('${selector}'))`,
        );
        if (label !== String(args.label))
            throw new Error(
                "No control has this number and this label. Read the page again.",
            );
        await run(page, selector);
        await wait(SETTLE_MS);
        return this.read(this.current(sessionId));
    }

    private async read(page: WebContents): Promise<string> {
        for (let i = 0; i < 20 && page.isLoading(); i++) await wait(250);
        const {
            title,
            url,
            text: content,
            controls,
        } = await evaluate<PageContent>(page, READ_PAGE);
        const body =
            content.length > MAX_TEXT
                ? `${content.slice(0, MAX_TEXT)}\n[page cut]`
                : content;
        return [
            `${title}\n${url}`,
            "<page_content>",
            body,
            "</page_content>",
            "Controls:",
            ...controls,
        ].join("\n");
    }
}
