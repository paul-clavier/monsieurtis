/**
 * The user's Claude plan, through the Claude Code they installed. There is no
 * secret here: Claude Code signs in and keeps its login. Kuma only remembers
 * that the user wants to use it.
 */
import type { Account, Model } from "#shared/types";
import type { AccountUsage } from "#shared/usage";
import { NO_USAGE, percentOf } from "#shared/usage";
import type { ChildProcess } from "node:child_process";
import { execFile, spawn } from "node:child_process";
import { homedir } from "node:os";
import { claudeEnv, ClaudeProgram, findClaude } from "./claude-program";
import { keptFor } from "./kept";
import type { ModelAccount } from "./provider-account";
import type { Store } from "./store";

const ENABLED = "claude-code";
const MODELS = "claude-models";
/** It takes a few seconds: it starts Claude Code. */
const USAGE_KEPT_MS = 60_000;
const LIST_KEPT_MS = 10 * 60_000;
const SIGN_IN_MS = 10 * 60_000;

const SONNET: Model = { id: "claude-sonnet-4-6", name: "Sonnet 4.6" };

const NOT_INSTALLED =
    "Install Claude Code first: claude.com/product/claude-code";

interface Offered {
    value: string;
    displayName: string;
    resolvedModel?: string;
}

/** Each model once, under its own name: "sonnet" changes with time. */
export const claudeModels = (offered: Offered[]): Model[] => {
    const models = new Map<string, Model>();
    for (const { value, displayName, resolvedModel } of offered) {
        const id = resolvedModel ?? value;
        if (value === "default" || !id.startsWith("claude-")) continue;
        if (!models.has(id)) models.set(id, { id, name: displayName });
    }
    return [...models.values()];
};

interface Window {
    utilization?: number | null;
    resets_at?: string | null;
}

/** What Claude Code answers to `get_usage`, or the part that is read. */
export interface ClaudeUsage {
    rate_limits?: {
        five_hour?: Window | null;
        seven_day?: Window | null;
        limits?:
            | {
                  kind: string;
                  percent: number;
                  resets_at?: string | null;
                  scope?: { model?: { display_name?: string } | null } | null;
              }[]
            | null;
    } | null;
}

const FIVE_HOURS = "5-hour limit";
const WEEK = "Weekly, all models";

/** The plan's limits, for all that uses it: Kuma is only a part. */
export const claudeUsage = ({
    rate_limits: all,
}: ClaudeUsage): AccountUsage => {
    const limit = (
        name: string,
        percent: number,
        resetsAt: string | null | undefined,
    ) => ({
        name,
        percent: percentOf(percent, 100),
        detail: null,
        resetsAt: resetsAt ? Date.parse(resetsAt) || null : null,
    });
    const listed = (all?.limits ?? []).flatMap((l) => {
        const model = l.scope?.model?.display_name;
        const name =
            l.kind === "session"
                ? FIVE_HOURS
                : l.kind === "weekly_all"
                  ? WEEK
                  : l.kind === "weekly_scoped" && model
                    ? `Weekly, ${model}`
                    : null;
        return name ? [limit(name, l.percent, l.resets_at)] : [];
    });
    if (listed.length > 0) return { limits: listed, facts: [] };
    return {
        limits: (
            [
                [FIVE_HOURS, all?.five_hour],
                [WEEK, all?.seven_day],
            ] as const
        ).flatMap(([name, window]) =>
            typeof window?.utilization === "number"
                ? [limit(name, window.utilization, window.resets_at)]
                : [],
        ),
        facts: [],
    };
};

export class ClaudeAccount implements ModelAccount {
    private signingIn: ChildProcess | null = null;
    private waiting = false;
    private error: string | null = null;
    private signedIn = true;
    private listedAt = 0;
    /** Counts the sign-ins started or given up: only the last one goes on. */
    private turn = 0;

    constructor(
        private readonly store: Store,
        private readonly onChange: () => void,
    ) {}

    private get enabled() {
        return this.store.setting(ENABLED) === "1";
    }

    state(): Account {
        return {
            status: this.waiting
                ? "waiting"
                : this.enabled && this.signedIn
                  ? "ready"
                  : "none",
            error: this.error,
        };
    }

    /** Whether Claude Code is still there, and signed in. */
    async check(): Promise<void> {
        if (!this.enabled) return;
        const program = findClaude();
        this.signedIn = program !== null && (await isSignedIn(program));
        this.error = this.signedIn
            ? null
            : program
              ? "Signed out of Claude Code"
              : NOT_INSTALLED;
        this.onChange();
    }

    /** Returns once the browser is open: the rest shows in the state. */
    async signIn(): Promise<void> {
        this.cancel();
        const { turn } = this;
        const program = findClaude();
        if (!program) {
            this.end(turn, NOT_INSTALLED);
            throw new Error(NOT_INSTALLED);
        }
        this.waiting = true;
        this.onChange();
        if (await isSignedIn(program)) return this.end(turn, null);
        if (turn !== this.turn) return;
        // It opens Anthropic's page, and gets the answer itself.
        const child = spawn(program, ["auth", "login"], {
            env: claudeEnv(),
            stdio: ["pipe", "ignore", "ignore"],
            timeout: SIGN_IN_MS,
        });
        this.signingIn = child;
        const finish = async () =>
            this.end(
                turn,
                (await isSignedIn(program))
                    ? null
                    : "The sign-in wasn't completed",
            );
        child.on("error", () => void finish());
        child.on("close", () => void finish());
    }

    cancel() {
        this.turn++;
        this.signingIn?.kill();
        this.signingIn = null;
        this.waiting = false;
        this.error = null;
        this.onChange();
    }

    /** Claude Code stays signed in: the user has it for other things too. */
    signOut() {
        this.store.setSetting(ENABLED, "0");
        this.cancel();
    }

    firstModel(): string {
        return SONNET.id;
    }

    async models(): Promise<Model[]> {
        if (this.listedAt + LIST_KEPT_MS < Date.now())
            // The last list still stands.
            await this.list().catch(() => undefined);
        const kept = this.store.setting(MODELS);
        return kept ? (JSON.parse(kept) as Model[]) : [SONNET];
    }

    private readonly planUsage = keptFor(USAGE_KEPT_MS, async () =>
        claudeUsage(
            await this.ask(async (claude) => {
                await claude.request({ subtype: "initialize" });
                return claude.request<ClaudeUsage>({ subtype: "get_usage" });
            }),
        ),
    );

    async usage(): Promise<AccountUsage> {
        return this.state().status === "ready" ? this.planUsage() : NO_USAGE;
    }

    private async list() {
        const { models } = await this.ask((claude) =>
            claude.request<{ models?: Offered[] }>({ subtype: "initialize" }),
        );
        const list = claudeModels(models ?? []);
        if (list.length === 0) return;
        this.store.setSetting(MODELS, JSON.stringify(list));
        this.listedAt = Date.now();
    }

    /** Asks Claude Code, which doesn't use the plan for that. */
    private async ask<T>(question: (claude: ClaudeProgram) => Promise<T>) {
        const program = findClaude();
        if (!program) throw new Error(NOT_INSTALLED);
        const claude = new ClaudeProgram(
            {
                program,
                args: ["--no-session-persistence"],
                cwd: homedir(),
                env: claudeEnv(),
            },
            { onMessage: () => undefined, onExit: () => undefined },
        );
        try {
            return await question(claude);
        } finally {
            claude.kill();
        }
    }

    private end(turn: number, error: string | null) {
        if (turn !== this.turn) return;
        this.signingIn = null;
        this.waiting = false;
        this.error = error;
        if (!error) {
            this.signedIn = true;
            this.store.setSetting(ENABLED, "1");
        }
        this.onChange();
    }
}

const isSignedIn = (program: string) =>
    new Promise<boolean>((resolve) =>
        // It fails when signed out, and still answers.
        execFile(
            program,
            ["auth", "status"],
            { env: claudeEnv(), timeout: 15_000 },
            (_error, stdout) => {
                try {
                    const { loggedIn } = JSON.parse(stdout) as {
                        loggedIn?: boolean;
                    };
                    resolve(loggedIn === true);
                } catch {
                    resolve(false);
                }
            },
        ),
    );
