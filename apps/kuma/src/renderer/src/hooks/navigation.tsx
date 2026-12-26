import type { ReactNode } from "react";
import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
} from "react";

export type View =
    | { page: "home" }
    | { page: "session"; id: string }
    | { page: "artefacts"; id?: string; tab?: "scripts" }
    | { page: "triggers"; id?: string }
    | { page: "profiles"; id?: string }
    | { page: "connectors" }
    | { page: "skills" }
    | { page: "settings" };

interface Navigation {
    view: View;
    go: (view: View) => void;
    back: () => void;
    forward: () => void;
    /** The dialog open over the page. */
    dialog: "search" | "new-session" | null;
    openDialog: (dialog: Navigation["dialog"]) => void;
}

const Context = createContext<Navigation | null>(null);

export const NavigationProvider = ({ children }: { children: ReactNode }) => {
    const [history, setHistory] = useState<{ views: View[]; at: number }>({
        views: [{ page: "home" }],
        at: 0,
    });
    const [dialog, openDialog] = useState<Navigation["dialog"]>(null);

    const go = useCallback((view: View) => {
        setHistory(({ views, at }) =>
            JSON.stringify(views[at]) === JSON.stringify(view)
                ? { views, at }
                : { views: [...views.slice(0, at + 1), view], at: at + 1 },
        );
        openDialog(null);
    }, []);
    const move = useCallback(
        (step: number) =>
            setHistory(({ views, at }) => ({
                views,
                at: Math.min(views.length - 1, Math.max(0, at + step)),
            })),
        [],
    );

    const value = useMemo<Navigation>(
        () => ({
            view: history.views[history.at]!,
            go,
            back: () => move(-1),
            forward: () => move(1),
            dialog,
            openDialog,
        }),
        [history, dialog, go, move],
    );
    return <Context value={value}>{children}</Context>;
};

export const useNavigation = (): Navigation => {
    const value = useContext(Context);
    if (!value) throw new Error("No NavigationProvider");
    return value;
};
