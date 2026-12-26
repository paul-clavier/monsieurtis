import { TooltipProvider } from "@monsieurtis/ui/components/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { queryClient } from "./api";
import { App } from "./app";
import { NavigationProvider } from "./hooks/navigation";
import "./styles.css";
import { followTheme } from "./utils/theme";

followTheme();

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
