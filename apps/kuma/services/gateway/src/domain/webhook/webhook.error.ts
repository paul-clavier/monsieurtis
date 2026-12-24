import { DomainError } from "@/utils/errors";

/** Not a token, or its webhook was deleted or turned off. */
export class WebhookNotFoundError extends DomainError {
    constructor() {
        super("WebhookNotFound", "Webhook not found");
    }
}

export class WebhookRefusedError extends DomainError {
    constructor() {
        super("WebhookRefused", "Kuma's server refused this call");
    }
}
