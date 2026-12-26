import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "../blocks/components/link.tsx";
import { Logo } from "../blocks/components/logo.tsx";

export const Site = ({ children }: { children: ReactNode }) => (
    <div className="flex min-h-screen flex-col">
        <header className="border-b">
            <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-6">
                <Link
                    to="/"
                    className="flex items-center gap-2 text-lg font-semibold"
                >
                    <Logo className="size-6" />
                    Ennies
                </Link>
                <Link
                    to="/a-propos"
                    className="ml-auto flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                    <InfoIcon className="size-4" />À propos
                </Link>
            </div>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="mt-12 border-t">
            <div className="mx-auto flex max-w-7xl flex-wrap gap-x-6 gap-y-1 px-4 py-4 text-xs text-muted-foreground sm:px-6">
                <span>Textes calculés, sans valeur officielle</span>
                <Link
                    to="/methodo"
                    className="hover:text-foreground hover:underline sm:ml-auto"
                >
                    Méthodo
                </Link>
                <span>
                    Inspiré de{" "}
                    <a
                        href="https://github.com/tissad-101010/LoiHub"
                        className="underline underline-offset-2 hover:text-foreground"
                    >
                        LoiHub
                    </a>
                </span>
            </div>
        </footer>
    </div>
);
