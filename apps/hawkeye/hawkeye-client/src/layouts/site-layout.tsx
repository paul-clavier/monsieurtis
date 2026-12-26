import { oidc } from "@/api/auth";
import { Message } from "@/blocks/components/message";
import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { LogOutIcon } from "lucide-react";

const COMING = ["Explore", "Records", "Agent"];

export const SiteLayout = () => {
    const { user, isAuthenticated, logout } = useAuth();
    const { pathname, href } = useLocation();
    const isSigningIn = pathname === "/auth/callback";
    return (
        <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 sm:px-6">
            <header className="flex h-14 items-center gap-6">
                <Link to="/" className="flex items-center gap-2 font-semibold">
                    <img src="/favicon.svg" alt="" className="size-5" />
                    Hawkeye
                </Link>
                {isAuthenticated && (
                    <>
                        <nav className="flex flex-1 gap-4 overflow-x-auto text-sm">
                            <Link
                                to="/rankings"
                                className="text-muted-foreground"
                                activeProps={{
                                    className: "font-medium !text-foreground",
                                }}
                            >
                                Rankings
                            </Link>
                            {COMING.map((name) => (
                                <span
                                    key={name}
                                    aria-disabled
                                    title="Not built yet"
                                    className="hidden text-muted-foreground/50 sm:inline"
                                >
                                    {name}
                                </span>
                            ))}
                        </nav>
                        <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Sign out"
                            title={`Sign out ${user?.email ?? ""}`}
                            onClick={() => void logout()}
                        >
                            <LogOutIcon />
                        </Button>
                    </>
                )}
            </header>
            <main className="flex-1 pb-16">
                {isAuthenticated || isSigningIn ? (
                    <Outlet />
                ) : (
                    <Message
                        title="Hawkeye is private"
                        detail="Sign in to see the rankings."
                    >
                        <Button onClick={() => void oidc.login(href)}>
                            Sign in
                        </Button>
                    </Message>
                )}
            </main>
        </div>
    );
};
