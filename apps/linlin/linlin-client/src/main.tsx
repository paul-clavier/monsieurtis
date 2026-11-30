import { AuthProvider, useAuth } from "@monsieurtis/ory-react";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { oidc } from "./api/auth";
import { queryClient } from "./api/query-client";
import { I18nProvider } from "./i18n/i18n";
import { router } from "./router";
import "./styles.css";

/**
 * Cached API data depends on who is asking: drop it and re-run the route
 * loaders whenever the signed-in user changes (sign-in, sign-out, another tab).
 */
const ResetOnUserChange = () => {
    const { user } = useAuth();
    const client = useQueryClient();
    const previous = useRef(user?.sub ?? null);

    useEffect(() => {
        const current = user?.sub ?? null;
        if (current === previous.current) return;
        previous.current = current;
        client.removeQueries();
        void router.invalidate();
    }, [user, client]);

    return null;
};

createRoot(document.getElementById("app")!).render(
    <StrictMode>
        <I18nProvider>
            <AuthProvider client={oidc}>
                <QueryClientProvider client={queryClient}>
                    <ResetOnUserChange />
                    <RouterProvider router={router} />
                </QueryClientProvider>
            </AuthProvider>
        </I18nProvider>
    </StrictMode>,
);
