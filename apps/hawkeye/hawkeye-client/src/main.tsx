import { AuthProvider } from "@monsieurtis/ory-react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { oidc } from "./api/auth";
import { queryClient } from "./api/query-client";
import { router } from "./router";
import "./styles.css";
import { keepFirstHtml } from "./utils/first-html";

// `index.html` did it a first time.
const dark = window.matchMedia("(prefers-color-scheme: dark)");
dark.addEventListener("change", () =>
    document.documentElement.classList.toggle("dark", dark.matches),
);

const app = document.getElementById("app")!;
keepFirstHtml(app, queryClient);
createRoot(app).render(
    <StrictMode>
        <AuthProvider client={oidc}>
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>
        </AuthProvider>
    </StrictMode>,
);
