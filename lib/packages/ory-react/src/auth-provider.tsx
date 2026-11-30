import {
    createContext,
    useContext,
    useMemo,
    useSyncExternalStore
    
} from "react";
import type {ReactNode} from "react";

import type { OidcClient, OidcUser } from "./oidc-client";

export interface AuthState {
    /** The signed-in user, or `null` for an anonymous visitor. */
    user: OidcUser | null;
    isAuthenticated: boolean;
    /** Redirects to the SSO login; comes back to `returnTo` (defaults to the current path). */
    login: (returnTo?: string) => Promise<never>;
    logout: () => Promise<void>;
    client: OidcClient;
}

const AuthContext = createContext<AuthState | null>(null);

export const AuthProvider = ({
    client,
    children,
}: {
    client: OidcClient;
    children: ReactNode;
}) => {
    const user = useSyncExternalStore(
        client.subscribe,
        client.getUser,
        () => null,
    );

    const value = useMemo<AuthState>(
        () => ({
            user,
            isAuthenticated: user !== null,
            login: (returnTo) =>
                client.login(
                    returnTo ??
                        window.location.pathname + window.location.search,
                ),
            logout: () => client.logout(),
            client,
        }),
        [client, user],
    );

    return (
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    );
};

export const useAuth = (): AuthState => {
    const value = useContext(AuthContext);
    if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
    return value;
};
