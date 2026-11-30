import { oidc } from "./auth";

export class ApiError extends Error {
    constructor(
        public readonly status: number,
        message: string,
        public readonly code?: string,
        public readonly details?: unknown,
    ) {
        super(message);
        this.name = "ApiError";
    }
}

interface ErrorBody {
    message?: string | string[];
    code?: string;
    details?: unknown;
}

const readError = async (response: Response): Promise<ApiError> => {
    const body = (await response.json().catch(() => ({}))) as ErrorBody;
    const message = Array.isArray(body.message)
        ? body.message.join(", ")
        : (body.message ?? response.statusText);
    return new ApiError(response.status, message, body.code, body.details);
};

/**
 * `fetch` against the API with the user's access token, when signed in.
 *
 * If the API rejects the token (revoked, rotated keys…) we refresh once and
 * retry. If the session cannot be refreshed it has been dropped, and the
 * request is retried anonymously so public content keeps working.
 */
export const apiFetch = async (
    path: string,
    init: RequestInit = {},
): Promise<Response> => {
    const send = (token: string | null) =>
        fetch(`/api${path}`, {
            ...init,
            headers: {
                ...init.headers,
                ...(token && { Authorization: `Bearer ${token}` }),
            },
        });

    const token = await oidc.getAccessToken();
    const response = await send(token);
    if (response.status !== 401 || !token) return response;

    const refreshed = await oidc.refreshAfterRejection(token);
    return send(refreshed);
};

export const request = async <T>(
    path: string,
    init?: RequestInit & { json?: unknown },
): Promise<T> => {
    const { json, ...rest } = init ?? {};
    const response = await apiFetch(path, {
        ...rest,
        headers:
            json === undefined
                ? rest.headers
                : { "content-type": "application/json", ...rest.headers },
        body: json === undefined ? rest.body : JSON.stringify(json),
    });
    if (!response.ok) throw await readError(response);
    return (await response.json()) as T;
};

export const toQueryString = (
    params: Record<string, string | undefined>,
): string => {
    const entries = Object.entries(params).filter(
        (entry): entry is [string, string] => entry[1] !== undefined,
    );
    return entries.length === 0
        ? ""
        : `?${entries.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
};
