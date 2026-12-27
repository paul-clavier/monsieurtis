import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import { Link, Outlet } from "@tanstack/react-router";
import { LogOutIcon } from "lucide-react";

const PAGES = [
    { to: "/rankings", label: "Rankings" },
    { to: "/palmares", label: "Palmares" },
    { to: "/explore", label: "Explore" },
    { to: "/records", label: "Records" },
    { to: "/agent", label: "Agent" },
] as const;

/** What their licences ask to say. */
const SOURCES = [
    {
        label: "Jeff Sackmann / Tennis Abstract",
        href: "https://github.com/JeffSackmann",
    },
    {
        label: "Match Charting Project",
        href: "https://github.com/JeffSackmann/tennis_MatchChartingProject",
    },
    { label: "TennisMyLife", href: "https://stats.tennismylife.org" },
    { label: "Wikipedia", href: "https://en.wikipedia.org/wiki/ATP_Tour" },
];

export const SiteLayout = () => (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 sm:px-6 has-data-wide:max-w-none">
        <header className="flex h-14 shrink-0 items-center gap-4 sm:gap-6">
            <Link to="/" className="flex items-center gap-2 font-semibold">
                <img src="/favicon.svg" alt="" className="size-5" />
                <span className="hidden sm:inline">Hawkeye</span>
            </Link>
            <nav className="flex flex-1 gap-3 overflow-x-auto text-[13px] [scrollbar-width:none] sm:gap-4 sm:text-sm">
                {PAGES.map(({ to, label }) => (
                    <Link
                        key={to}
                        to={to}
                        className="text-muted-foreground hover:text-foreground"
                        activeProps={{
                            className: "font-medium !text-foreground",
                        }}
                    >
                        {label}
                    </Link>
                ))}
            </nav>
            <SignOut />
        </header>
        <main className="flex flex-1 flex-col pb-10">
            <Outlet />
        </main>
        <footer className="border-t py-4 text-xs text-muted-foreground">
            Data:{" "}
            {SOURCES.map(({ label, href }, i) => (
                <span key={href}>
                    {i > 0 && ", "}
                    <a href={href} className="underline underline-offset-2">
                        {label}
                    </a>
                </span>
            ))}{" "}
            and ESPN, reworked here. Shared under{" "}
            <a
                href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
                className="underline underline-offset-2"
            >
                CC BY-NC-SA 4.0
            </a>
            : no commercial use.
        </footer>
    </div>
);

const SignOut = () => {
    const { user, logout } = useAuth();
    if (!user) return null;
    return (
        <Button
            size="icon"
            variant="ghost"
            aria-label="Sign out"
            title={`Sign out ${user.email ?? ""}`}
            onClick={() => void logout()}
        >
            <LogOutIcon />
        </Button>
    );
};
