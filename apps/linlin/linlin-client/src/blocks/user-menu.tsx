import { useI18n } from "@/i18n/i18n";
import { useAuth } from "@monsieurtis/ory-react";
import { Avatar, AvatarFallback } from "@monsieurtis/ui/components/avatar";
import { Button } from "@monsieurtis/ui/components/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@monsieurtis/ui/components/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import { LogInIcon, LogOutIcon, UserRoundIcon } from "lucide-react";
import { LanguageMenuItems } from "./language-menu";

/** "Paul Clavier" → "PC", "paul@x.com" → "P"; `null` when there is nothing. */
export const initialsOf = (
    name: string | null,
    email: string | null,
): string | null => {
    const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
    const letters =
        words.length > 1
            ? [words[0], words.at(-1)]
            : words.length === 1
              ? [words[0]]
              : email
                ? [email]
                : [];
    const initials = letters
        .map((word) => word?.charAt(0) ?? "")
        .join("")
        .toUpperCase();
    return initials || null;
};

export const UserMenu = () => {
    const { user, login, logout } = useAuth();
    const navigate = useNavigate();
    const { t } = useI18n();

    if (!user) {
        return (
            <Button
                size="sm"
                variant="outline"
                className="nav-action"
                onClick={() => void login()}
                aria-label={t.user.signIn}
            >
                <LogInIcon />
                <span className="nav-label">{t.user.signIn}</span>
            </Button>
        );
    }

    const label = user.name ?? user.email ?? t.user.account;
    const initials = initialsOf(user.name, user.email);
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    size="icon"
                    variant="ghost"
                    className="rounded-full"
                    aria-label={t.user.account}
                    title={label}
                >
                    <Avatar className="size-8">
                        <AvatarFallback className="bg-accent text-xs font-medium text-accent-foreground">
                            {initials ?? <UserRoundIcon className="size-4" />}
                        </AvatarFallback>
                    </Avatar>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuLabel className="flex flex-col gap-0.5">
                    {user.name && <span>{user.name}</span>}
                    {user.email && (
                        <span className="font-normal text-muted-foreground">
                            {user.email}
                        </span>
                    )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <LanguageMenuItems />
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    onSelect={() =>
                        void logout().then(() => navigate({ to: "/" }))
                    }
                >
                    <LogOutIcon />
                    {t.user.signOut}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
