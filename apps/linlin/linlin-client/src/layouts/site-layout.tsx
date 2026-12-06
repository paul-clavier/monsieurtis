import { Logo } from "@/blocks/components/logo";
import { LanguageMenu } from "@/blocks/language-menu";
import { UserMenu } from "@/blocks/user-menu";
import { useI18n } from "@/i18n/i18n";
import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import { Toaster } from "@monsieurtis/ui/components/sonner";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { ReactQueryDevtoolsPanel } from "@tanstack/react-query-devtools";
import { Link, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { BookmarkIcon, CarrotIcon, ChefHatIcon, PlusIcon } from "lucide-react";

export const SiteLayout = () => {
    const { isAuthenticated } = useAuth();
    const { t } = useI18n();
    return (
        <div className="site flex min-h-screen flex-col">
            <header className="site-header">
                <div className="site-header-bar">
                    <Logo />
                    <nav className="site-nav">
                        {isAuthenticated && (
                            <>
                                <Button size="sm" asChild>
                                    <Link
                                        to="/setups/new"
                                        aria-label={t.layout.newSetup}
                                        className="nav-action"
                                    >
                                        <PlusIcon />
                                        <span className="nav-label">
                                            {t.layout.newSetup}
                                        </span>
                                    </Link>
                                </Button>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    asChild
                                    title={t.layout.prep}
                                >
                                    <Link
                                        to="/commis"
                                        aria-label={t.layout.prep}
                                        activeProps={{ "data-active": "" }}
                                    >
                                        <ChefHatIcon />
                                    </Link>
                                </Button>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    asChild
                                    title={t.layout.ingredients}
                                >
                                    <Link
                                        to="/ingredients"
                                        aria-label={t.layout.ingredients}
                                        activeProps={{ "data-active": "" }}
                                    >
                                        <CarrotIcon />
                                    </Link>
                                </Button>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    asChild
                                    title={t.layout.tags}
                                >
                                    <Link
                                        to="/tags"
                                        aria-label={t.layout.tags}
                                        activeProps={{ "data-active": "" }}
                                    >
                                        <BookmarkIcon />
                                    </Link>
                                </Button>
                            </>
                        )}
                        {!isAuthenticated && <LanguageMenu />}
                        <UserMenu />
                    </nav>
                </div>
            </header>
            <main className="site-main">
                <Outlet />
            </main>
            <footer className="site-footer">{t.layout.footer}</footer>
            <Toaster position="bottom-center" />
            {import.meta.env.DEV && (
                <TanStackDevtools
                    config={{ position: "bottom-right" }}
                    plugins={[
                        {
                            name: "TanStack Router",
                            render: <TanStackRouterDevtoolsPanel />,
                        },
                        {
                            name: "TanStack Query",
                            render: <ReactQueryDevtoolsPanel />,
                        },
                    ]}
                />
            )}
        </div>
    );
};
