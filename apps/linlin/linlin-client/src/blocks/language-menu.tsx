import { useI18n } from "@/i18n/i18n";
import type { Lang } from "@/i18n/messages";
import { Button } from "@monsieurtis/ui/components/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@monsieurtis/ui/components/dropdown-menu";
import { CheckIcon, LanguagesIcon } from "lucide-react";

/** Header icon opening a menu of the site's languages. */
export const LanguageMenu = () => {
    const { t, lang, setLang } = useI18n();
    const choices: { value: Lang; label: string }[] = [
        { value: "fr", label: t.language.french },
        { value: "en", label: t.language.english },
    ];

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t.language.label}
                    title={t.language.label}
                >
                    <LanguagesIcon />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {choices.map((choice) => (
                    <DropdownMenuItem
                        key={choice.value}
                        lang={choice.value}
                        onSelect={() => setLang(choice.value)}
                    >
                        <CheckIcon
                            className={
                                choice.value === lang ? undefined : "invisible"
                            }
                        />
                        {choice.label}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
