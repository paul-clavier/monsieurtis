import { invalidate, useApi } from "#/api";
import { ChatGptWelcome } from "#/blocks/chatgpt";
import { NewSessionDialog } from "#/blocks/new-session-dialog";
import { SearchDialog } from "#/blocks/search-dialog";
import { AppSidebar } from "#/blocks/sidebar";
import { BrowserPagesProvider } from "#/hooks/browser-pages";
import { useNavigation } from "#/hooks/navigation";
import { ArtefactsPage } from "#/pages/artefacts-page";
import { ConnectorsPage } from "#/pages/connectors-page";
import { HomePage } from "#/pages/home-page";
import { ProfilesPage } from "#/pages/profiles-page";
import { SessionPage } from "#/pages/session-page";
import { SettingsPage } from "#/pages/settings-page";
import { SignInPage } from "#/pages/sign-in-page";
import { SkillsPage } from "#/pages/skills-page";
import { TriggersPage } from "#/pages/triggers-page";
import {
    SidebarInset,
    SidebarProvider,
    useSidebar,
} from "@monsieurtis/ui/components/sidebar";
import { Toaster } from "@monsieurtis/ui/components/sonner";
import { useEffect, useEffectEvent } from "react";

export const App = () => {
    const { data: state } = useApi("getState");

    useEffect(
        () =>
            window.kuma.onPush((message) => {
                if (message.type === "changed") invalidate(message.topics);
            }),
        [],
    );

    if (!state) return null;
    return (
        <>
            {state.user ? (
                <SidebarProvider className="h-full min-h-0">
                    <Commands />
                    <ChatGptWelcome />
                    <AppSidebar />
                    <SidebarInset className="min-w-0 overflow-hidden">
                        <BrowserPagesProvider>
                            <CurrentPage />
                        </BrowserPagesProvider>
                    </SidebarInset>
                    <SearchDialog />
                    <NewSessionDialog />
                </SidebarProvider>
            ) : (
                <SignInPage error={state.authError} />
            )}
            <Toaster position="bottom-right" />
        </>
    );
};

const CurrentPage = () => {
    const { view } = useNavigation();
    switch (view.page) {
        case "home":
            return <HomePage />;
        case "session":
            return <SessionPage key={view.id} id={view.id} />;
        case "artefacts":
            return <ArtefactsPage id={view.id} tab={view.tab} />;
        case "triggers":
            return <TriggersPage key={view.id} id={view.id} />;
        case "profiles":
            return <ProfilesPage key={view.id} id={view.id} />;
        case "connectors":
            return <ConnectorsPage />;
        case "skills":
            return <SkillsPage />;
        case "settings":
            return <SettingsPage />;
    }
};

/** What the menu bar and its shortcuts do. */
const Commands = () => {
    const { view, go, back, forward, openDialog } = useNavigation();
    const { toggleSidebar } = useSidebar();
    const { data: sessions = [] } = useApi("listSessions");

    const step = (by: number) => {
        if (sessions.length === 0) return;
        const at = sessions.findIndex(
            (s) => view.page === "session" && s.id === view.id,
        );
        const next = at < 0 ? 0 : (at + by + sessions.length) % sessions.length;
        go({ page: "session", id: sessions[next]!.id });
    };
    const onPush = useEffectEvent(
        (message: Parameters<Parameters<typeof window.kuma.onPush>[0]>[0]) => {
            if (message.type === "open-session")
                go({ page: "session", id: message.sessionId });
            if (message.type !== "command") return;
            switch (message.command) {
                case "new-session":
                    return openDialog("new-session");
                case "search":
                    return openDialog("search");
                case "settings":
                    return go({ page: "settings" });
                case "toggle-sidebar":
                    return toggleSidebar();
                case "back":
                    return back();
                case "forward":
                    return forward();
                case "next-session":
                    return step(1);
                case "previous-session":
                    return step(-1);
            }
        },
    );
    useEffect(() => window.kuma.onPush((message) => onPush(message)), []);
    return null;
};
