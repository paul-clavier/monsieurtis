import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type * as Playwright from "playwright-core";
import type { BrowserContext, Locator, Page } from "playwright-core";
import { paths } from "../paths";
import type { HostedConnector } from "./types";
import { objectSchema, text } from "./types";

/** Given to Kuma itself when trying things, away from the real keychain. */
export const MOCK_KEYCHAIN = "use-mock-keychain";
const MAX_TEXT = 20_000;
const ACTION_TIMEOUT_MS = 10_000;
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

const load = createRequire(import.meta.url);

/** Playwright drives Chromium. It looks for it where this variable says. */
let loaded: typeof Playwright | null = null;
const playwright = () => {
    if (loaded) return loaded;
    const before = process.env.PLAYWRIGHT_BROWSERS_PATH;
    process.env.PLAYWRIGHT_BROWSERS_PATH = paths.browsers;
    loaded = load("playwright-core") as typeof Playwright;
    // Read once, when it loads: the user's own tools keep theirs.
    if (before === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    else process.env.PLAYWRIGHT_BROWSERS_PATH = before;
    return loaded;
};

/**
 * A Chromium of Kuma's own: not the user's browser, but a window they see and
 * can take over, to sign in for instance. Each session has a tab in it.
 */
export class BrowserConnector {
    private context: Promise<BrowserContext> | null = null;
    private readonly tabs = new Map<string, Page>();
    private installing = false;
    private installError: string | null = null;

    constructor(
        private readonly changed: () => void,
        private readonly mockKeychain: boolean,
    ) {}

    /** Downloads the Chromium that goes with this version of Playwright. */
    async install(): Promise<void> {
        if (this.installing) return;
        this.installing = true;
        this.installError = null;
        this.changed();
        try {
            await promisify(execFile)(
                process.execPath,
                [
                    join(dirname(load.resolve("playwright-core")), "cli.js"),
                    "install",
                    "--no-shell",
                    "chromium",
                ],
                {
                    env: {
                        ...process.env,
                        ELECTRON_RUN_AS_NODE: "1",
                        PLAYWRIGHT_BROWSERS_PATH: paths.browsers,
                    },
                },
            );
        } catch {
            this.installError = "Chromium could not be downloaded";
        }
        this.installing = false;
        this.changed();
    }

    close(sessionId: string) {
        void this.tabs
            .get(sessionId)
            ?.close()
            .catch(() => undefined);
    }

    /** Whether there is a Chromium to close before quitting. */
    get isOpen(): boolean {
        return this.context !== null;
    }

    async closeAll() {
        const context = await this.context?.catch(() => null);
        await context?.close().catch(() => undefined);
    }

    private installed(): boolean {
        return existsSync(playwright().chromium.executablePath());
    }

    build(): HostedConnector {
        const read = { grants: ["read"], grantFor: () => "read" };
        const act = { grants: ["act"], grantFor: () => "act" };
        return {
            info: {
                id: "browser",
                type: "builtin",
                name: "Browser",
                description: "Chromium, with a profile of Kuma's own",
                status: this.installing
                    ? "connecting"
                    : this.installed()
                      ? "ready"
                      : "missing",
                detail: this.installing
                    ? "Downloading Chromium"
                    : this.installError,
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
                        "Open a web page and read it: its text, and its numbered links, buttons and fields.",
                    parameters: objectSchema(
                        { url: text("An http or https address") },
                        ["url"],
                    ),
                    describe: (args) => String(args.url),
                    run: async (args, { session }) => {
                        const url = new URL(String(args.url));
                        if (!/^https?:$/.test(url.protocol))
                            throw new Error("Only web pages can be opened");
                        const page = await this.tab(session.id);
                        await page.goto(url.href, {
                            waitUntil: "domcontentloaded",
                        });
                        return this.read(page);
                    },
                },
                {
                    ...read,
                    name: "browser_read",
                    label: "Read page",
                    description: "Read the page that is open in the browser.",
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
                        this.act(session.id, args, (control) =>
                            control.click(),
                        ),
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
                        this.act(session.id, args, async (control) => {
                            await control.fill(String(args.text));
                            if (args.submit) await control.press("Enter");
                        }),
                },
            ],
        };
    }

    /** Started at the first page, and again if the user closed it. */
    private open(): Promise<BrowserContext> {
        this.context ??= (async () => {
            if (!this.installed())
                throw new Error(
                    "Chromium isn't installed. The user can install it in Connectors.",
                );
            const context = await playwright().chromium.launchPersistentContext(
                paths.browserProfile,
                {
                    headless: false,
                    chromiumSandbox: true,
                    viewport: null,
                    // Playwright's defaults have Chromium keep the sites'
                    // sign-ins without the keychain.
                    ignoreDefaultArgs: this.mockKeychain
                        ? []
                        : [`--${MOCK_KEYCHAIN}`, "--password-store=basic"],
                    // Quitting is the app's to handle.
                    handleSIGINT: false,
                    handleSIGTERM: false,
                    handleSIGHUP: false,
                },
            );
            context.setDefaultTimeout(ACTION_TIMEOUT_MS);
            context.setDefaultNavigationTimeout(30_000);
            context.on("close", () => {
                this.context = null;
                this.tabs.clear();
            });
            return context;
        })().catch((error: Error) => {
            this.context = null;
            throw error;
        });
        return this.context;
    }

    private async tab(sessionId: string): Promise<Page> {
        const current = this.tabs.get(sessionId);
        if (current && !current.isClosed()) return current;
        const context = await this.open();
        // Chromium starts with an empty tab: the first session takes it.
        const used = new Set(this.tabs.values());
        const page =
            context
                .pages()
                .find((p) => !used.has(p) && p.url() === "about:blank") ??
            (await context.newPage());
        this.follow(sessionId, page);
        return page;
    }

    /** A link that opens a new tab takes the session with it. */
    private follow(sessionId: string, page: Page) {
        this.tabs.set(sessionId, page);
        page.on("popup", (popup) => this.follow(sessionId, popup));
        page.on("close", () => {
            if (this.tabs.get(sessionId) !== page) return;
            this.tabs.delete(sessionId);
        });
    }

    private current(sessionId: string): Page {
        const page = this.tabs.get(sessionId);
        if (!page) throw new Error("No page is open. Use browser_open first.");
        return page;
    }

    private address(sessionId: string): string {
        return this.tabs.get(sessionId)?.url() ?? "";
    }

    private async act(
        sessionId: string,
        args: Record<string, unknown>,
        run: (control: Locator) => Promise<void>,
    ): Promise<string> {
        const page = this.current(sessionId);
        const selector = `[data-kuma="${Math.trunc(Number(args.control))}"]`;
        // The label is what the user approved: it has to be this control's.
        const label = await page.evaluate<string | null>(
            `((e) => e && ${LABEL_OF}(e))(document.querySelector('${selector}'))`,
        );
        if (label !== String(args.label))
            throw new Error(
                "No control has this number and this label. Read the page again.",
            );
        await run(page.locator(selector));
        await page.waitForTimeout(SETTLE_MS).catch(() => undefined);
        // It may have opened another tab, or closed this one.
        return this.read(this.current(sessionId));
    }

    private async read(page: Page): Promise<string> {
        await page
            .waitForLoadState("load", { timeout: 5000 })
            .catch(() => undefined);
        const {
            title,
            url,
            text: content,
            controls,
        } = await page.evaluate<PageContent>(READ_PAGE);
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
