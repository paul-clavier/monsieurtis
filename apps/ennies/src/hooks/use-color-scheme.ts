import { useEffect } from "react";

/** The shared components are dark under a "dark" class, and not by a media query. */
export const useColorScheme = (): void => {
    useEffect(() => {
        const query = window.matchMedia("(prefers-color-scheme: dark)");
        const apply = () =>
            document.documentElement.classList.toggle("dark", query.matches);
        apply();
        query.addEventListener("change", apply);
        return () => query.removeEventListener("change", apply);
    }, []);
};
