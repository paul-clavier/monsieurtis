import type { Provider } from "#shared/models";
import { PROVIDER_NAMES } from "#shared/models";
import type { Account, Model } from "#shared/types";
import type { AccountUsage } from "#shared/usage";
import { NO_USAGE } from "#shared/usage";
import { listenForRedirect, SignInCancelled } from "./loopback";
import type { Store } from "./store";

const LIST_KEPT_MS = 10 * 60_000;

/** A model, as Pi's `models.json` describes it. */
export interface PiModel {
    id: string;
    name: string;
    reasoning: boolean;
    thinkingLevelMap?: Record<string, string | null | undefined>;
    compat?: Record<string, unknown>;
    input: ("text" | "image")[];
    contextWindow: number;
    maxTokens: number;
    cost: { input: 0; output: 0; cacheRead: 0; cacheWrite: 0 };
}

export const NO_COST = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
} as const;

export type AccountStore = Pick<
    Store,
    "secret" | "setSecret" | "setting" | "setSetting"
>;

export interface AccountOptions {
    store: AccountStore;
    open: (url: string) => Promise<void>;
    onChange: () => void;
    onModels: () => void;
}

type Finished =
    /** The secret to keep, and the models it gives access to. */
    | { secret: string; models: PiModel[] | null }
    /** The browser has to go through another page first. */
    | { next: SignIn };

/** What the app asks of any account that models run on. */
export interface ModelAccount {
    state: () => Account;
    signIn: () => Promise<void>;
    cancel: () => void;
    signOut: () => void;
    models: () => Promise<Model[]>;
    /** The model to use when none was chosen. */
    firstModel: () => string;
    /** What the provider says was used, of this model or of all. */
    usage: (model: string | null) => Promise<AccountUsage>;
}

/** Where a sign-in goes, and what to do once the browser is back. */
export interface SignIn {
    port: number;
    path: string;
    state: string | null;
    url: string;
    finish: (params: URLSearchParams) => Promise<Finished>;
}

/**
 * An account whose models Kuma runs, most signed in to in the browser. Its secret is
 * kept under the provider's name, and the last list of models too, for Pi to
 * know them before the next one is there.
 */
export abstract class ProviderAccount implements ModelAccount {
    private pending: { cancel: () => Promise<void> } | null = null;
    private waiting = false;
    private error: string | null = null;
    /** Counts the sign-ins started or given up: only the last one goes on. */
    private turn = 0;
    private listedAt = 0;

    constructor(
        readonly provider: Provider,
        protected readonly options: AccountOptions,
    ) {}

    protected abstract prepare(): Promise<SignIn>;
    protected abstract list(): Promise<PiModel[]>;
    abstract firstModel(): string;
    /** What is known before any list came. */
    protected readonly builtIn: PiModel[] = [];
    /** For a secret that was obtained but won't be used. */
    protected discard(_secret: string): Promise<void> {
        return Promise.resolve();
    }

    /** Most say nothing. */
    usage(_model: string | null): Promise<AccountUsage> {
        return Promise.resolve(NO_USAGE);
    }

    state(): Account {
        return {
            status: this.waiting ? "waiting" : this.secret ? "ready" : "none",
            error: this.error,
        };
    }

    protected get secret(): string | null {
        return this.options.store.secret(this.provider);
    }

    protected set secret(value: string | null) {
        this.options.store.setSecret(this.provider, value);
    }

    /** Returns once the browser is open: the rest shows in the state. */
    async signIn(): Promise<void> {
        this.cancel();
        const { turn } = this;
        this.waiting = true;
        this.options.onChange();
        try {
            await this.browse(await this.prepare(), turn);
        } catch (error) {
            this.end(turn, (error as Error).message);
            throw error;
        }
    }

    cancel() {
        this.turn++;
        void this.pending?.cancel();
        this.pending = null;
        this.waiting = false;
        this.error = null;
        this.options.onChange();
    }

    /** Uses a secret that was obtained in the user's app, or none. */
    adopt(secret: string | null) {
        this.secret = secret;
        this.listedAt = 0;
        this.cancel();
    }

    signOut() {
        this.secret = null;
        this.cancel();
    }

    /** The provider no longer takes the secret. */
    protected signedOut() {
        this.secret = null;
        this.fail(`Signed out by ${PROVIDER_NAMES[this.provider]}`);
    }

    protected fail(error: string) {
        this.error = error;
        this.options.onChange();
    }

    known(): PiModel[] {
        const list = this.options.store.setting(this.listKey);
        return list ? (JSON.parse(list) as PiModel[]) : this.builtIn;
    }

    async models(): Promise<Model[]> {
        if (this.listedAt + LIST_KEPT_MS < Date.now())
            // Offline: the last list still stands.
            await this.list().then(
                (models) => this.keep(models),
                () => undefined,
            );
        return this.known().map(({ id, name }) => ({ id, name }));
    }

    private get listKey() {
        return `${this.provider}-models`;
    }

    protected keep(models: PiModel[]) {
        if (models.length === 0) return;
        this.options.store.setSetting(this.listKey, JSON.stringify(models));
        this.listedAt = Date.now();
        this.options.onModels();
    }

    private async browse(signIn: SignIn, turn: number) {
        const { port, path, state, url, finish } = signIn;
        const redirect = await listenForRedirect(port, path, state);
        if (turn !== this.turn) return void redirect.cancel();
        this.pending = redirect;
        void this.complete(redirect.result.then(finish), turn);
        await this.options.open(url);
    }

    private async complete(finished: Promise<Finished>, turn: number) {
        try {
            const done = await finished;
            if (turn !== this.turn) {
                if ("secret" in done) await this.discard(done.secret);
                return;
            }
            if ("next" in done) return await this.browse(done.next, turn);
            if (done.models) this.keep(done.models);
            this.secret = done.secret;
            this.end(turn, null);
        } catch (error) {
            this.end(
                turn,
                error instanceof SignInCancelled ||
                    (error as Error).message === "access_denied"
                    ? "The sign-in wasn't completed"
                    : (error as Error).message,
            );
        }
    }

    private end(turn: number, error: string | null) {
        if (turn !== this.turn) return;
        void this.pending?.cancel();
        this.pending = null;
        this.waiting = false;
        this.error = error;
        this.options.onChange();
    }
}
