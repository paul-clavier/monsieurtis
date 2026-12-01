import { useI18n } from "@/i18n/i18n";
import { useAuth } from "@monsieurtis/ory-react";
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

export const UserMenu = () => {
    const { user, login, logout, logoutEverywhere } = useAuth();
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
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    size="sm"
                    variant="ghost"
                    className="nav-action"
                    aria-label={t.user.account}
                    title={label}
                >
                    <UserRoundIcon />
                    <span className="nav-label max-w-32 truncate">{label}</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {user.email && (
                    <>
                        <DropdownMenuLabel className="font-normal text-muted-foreground">
                            {user.email}
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                    </>
                )}
                <DropdownMenuItem
                    onSelect={() =>
                        void logout().then(() => navigate({ to: "/" }))
                    }
                >
                    <LogOutIcon />
                    {t.user.signOut}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void logoutEverywhere()}>
                    <LogOutIcon />
                    {t.user.signOutEverywhere}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
