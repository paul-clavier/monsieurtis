import { oidc } from "./auth";

export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = "ApiError";
    }
}

/** Refreshes the token once when the API refuses it. */
export async function get<TResult>(
    path: string,
    signal?: AbortSignal,
): Promise<TResult> {
    const send = (token: string | null) =>
        fetch(`/api${path}`, {
            signal,
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
    const token = await oidc.getAccessToken();
    let response = await send(token);
    if (response.status === 401 && token) {
        response = await send(await oidc.refreshAfterRejection(token));
    }
    if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
            message?: string;
        };
        throw new ApiError(
            response.status,
            body.message ?? response.statusText,
        );
    }
    return (await response.json()) as TResult;
}
