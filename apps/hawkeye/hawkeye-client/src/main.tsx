import { AuthProvider } from "@monsieurtis/ory-react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { oidc } from "./api/auth";
import { queryClient } from "./api/query-client";
import { router } from "./router";
import "./styles.css";

// The shared components read their dark colours from this class.
const dark = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () =>
    document.documentElement.classList.toggle("dark", dark.matches);
dark.addEventListener("change", applyTheme);
applyTheme();

createRoot(document.getElementById("app")!).render(
    <StrictMode>
        <AuthProvider client={oidc}>
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>
        </AuthProvider>
    </StrictMode>,
);
