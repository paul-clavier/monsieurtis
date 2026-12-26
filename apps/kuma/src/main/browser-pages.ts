/**
 * The pages of the browser panel, one for each session. The window holds them,
 * and tells which is whose: the user and the session's agent see the same one.
 */
import type { PushMessage } from "#shared/api";
import type { WebContents } from "electron";

const OPEN_TIMEOUT_MS = 10_000;

export class BrowserPages {
    private readonly pages = new Map<string, WebContents>();
    private readonly waiting = new Map<
        string,
        ((page: WebContents) => void)[]
    >();

    constructor(private readonly push: (message: PushMessage) => void) {}

    /** The window opened a page for this session. */
    attach(sessionId: string, page: WebContents) {
        if (this.pages.get(sessionId) !== page) {
            this.pages.set(sessionId, page);
            page.once("destroyed", () => {
                if (this.pages.get(sessionId) === page)
                    this.pages.delete(sessionId);
            });
        }
        for (const ready of this.waiting.get(sessionId) ?? []) ready(page);
        this.waiting.delete(sessionId);
    }

    current(sessionId: string): WebContents | undefined {
        return this.pages.get(sessionId);
    }

    /** The session's page, in its panel, which opens for the first one. */
    async open(sessionId: string): Promise<WebContents> {
        const known = this.pages.get(sessionId);
        if (known) return known;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.waiting.delete(sessionId);
                reject(new Error("Kuma's browser couldn't be opened"));
            }, OPEN_TIMEOUT_MS);
            this.waiting.set(sessionId, [
                ...(this.waiting.get(sessionId) ?? []),
                (page) => {
                    clearTimeout(timer);
                    resolve(page);
                },
            ]);
            this.push({ type: "browser", sessionId, open: true });
        });
    }

    close(sessionId: string) {
        this.push({ type: "browser", sessionId, open: false });
    }
}
