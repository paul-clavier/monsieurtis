import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useColorScheme } from "./hooks/use-color-scheme.ts";
import { useLocation } from "./hooks/use-search-state.ts";
import { Site } from "./layouts/site.tsx";
import { About } from "./pages/about.tsx";
import { DossierPage } from "./pages/dossier.tsx";
import { Home } from "./pages/home.tsx";
import { Method } from "./pages/method.tsx";
import "./styles.css";

const App = () => {
    useColorScheme();
    const id = useLocation().pathname.split("/")[1];
    return (
        <Site>
            {!id ? (
                <Home />
            ) : id === "a-propos" ? (
                <About />
            ) : id === "methodo" ? (
                <Method />
            ) : (
                <DossierPage key={id} id={id} />
            )}
        </Site>
    );
};

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
