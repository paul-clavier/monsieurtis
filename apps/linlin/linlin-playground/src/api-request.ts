export interface ApiRequest {
    url: string;
    headers: Record<string, string>;
}

/** Signs a call to our API, and only to it. */
export const signRequest = async <T extends ApiRequest>(
    request: T,
    origin: string,
    getToken: () => Promise<string | null>,
): Promise<T> => {
    const { origin: target, pathname } = new URL(request.url, origin);
    if (target !== origin || !pathname.startsWith("/api/")) return request;
    const token = await getToken();
    if (token) request.headers.Authorization = `Bearer ${token}`;
    return request;
};
