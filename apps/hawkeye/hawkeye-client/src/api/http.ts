export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = "ApiError";
    }
}

export async function send(
    path: string,
    init: RequestInit = {},
): Promise<Response> {
    const response = await fetch(`/api${path}`, init);
    if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
            message?: string;
        };
        throw new ApiError(
            response.status,
            body.message ?? response.statusText,
        );
    }
    return response;
}

export async function get<TResult>(
    path: string,
    signal?: AbortSignal,
): Promise<TResult> {
    const response = await send(path, { signal });
    return (await response.json()) as TResult;
}
