import { TooltipProvider } from "@monsieurtis/ui/components/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { queryClient } from "./api";
import { App } from "./app";
import { NavigationProvider } from "./hooks/navigation";
import "./styles.css";

const dark = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () =>
    document.documentElement.classList.toggle("dark", dark.matches);
dark.addEventListener("change", applyTheme);
applyTheme();

createRoot(document.getElementById("app")!).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <NavigationProvider>
                <TooltipProvider>
                    <App />
                </TooltipProvider>
            </NavigationProvider>
        </QueryClientProvider>
    </StrictMode>,
);
