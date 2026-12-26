/** An account that is a key: the user makes it at the provider and pastes it. */
import { PROVIDER_NAMES } from "#shared/models";
import type { PiModel, SignIn } from "./provider-account";
import { ProviderAccount } from "./provider-account";

export abstract class KeyAccount extends ProviderAccount {
    /** Who checks the key. */
    protected abstract readonly maker: string;
    /** The model to use when none was chosen, if the key has it. */
    protected abstract readonly first: string;

    /** The provider's list of models, which it only gives to a good key. */
    protected abstract ask(key: string): Promise<Response>;
    protected abstract read(response: Response): Promise<PiModel[]>;
    /** Whether an answer says that the key is no good. */
    protected abstract isRefused(status: number, body: string): boolean;

    key(): string | null {
        return this.secret;
    }

    /** Keeps the key once the provider has taken it. */
    async useKey(key: string) {
        const response = await this.ask(key).catch(() => null);
        if (!response) throw new Error(`${this.maker} can't be reached`);
        if (!response.ok) {
            const body = await response.text().catch(() => "");
            throw new Error(
                response.status === 403 || this.isRefused(response.status, body)
                    ? `${this.maker} doesn't take this key`
                    : `${this.maker} didn't answer (${response.status})`,
            );
        }
        const models = await this.read(response);
        if (models.length === 0)
            throw new Error("This key gives access to no model Kuma can use");
        this.keep(models);
        this.secret = key;
        this.cancel();
    }

    /** Drops the key once an answer says it was deleted at the provider. */
    failed(status: number, body: string) {
        if (!this.isRefused(status, body)) return;
        this.secret = null;
        this.fail(`${this.maker} no longer takes this key`);
    }

    firstModel(): string {
        const known = this.known();
        return known.some((m) => m.id === this.first)
            ? this.first
            : (known[0]?.id ?? this.first);
    }

    protected prepare(): Promise<SignIn> {
        return Promise.reject(
            new Error(
                `Add your ${PROVIDER_NAMES[this.provider]} key in Settings`,
            ),
        );
    }

    protected async list(): Promise<PiModel[]> {
        const key = this.secret;
        if (!key) return [];
        const response = await this.ask(key);
        if (!response.ok) throw new Error(`No models (${response.status})`);
        return this.read(response);
    }
}
