import { oidc } from "./auth";
import { ApiError, send } from "./http";

/** Refreshes the token once when the API refuses it. */
export async function sendSignedIn(
    path: string,
    init: RequestInit,
): Promise<Response> {
    const sendWith = (token: string | null) => {
        if (!token) throw new ApiError(401, "Sign in again to ask.");
        const headers = new Headers(init.headers);
        headers.set("Authorization", `Bearer ${token}`);
        return send(path, { ...init, headers });
    };
    const token = await oidc.getAccessToken();
    try {
        return await sendWith(token);
    } catch (error) {
        const isRefused = error instanceof ApiError && error.status === 401;
        if (!isRefused || !token) throw error;
        return sendWith(await oidc.refreshAfterRejection(token));
    }
}
