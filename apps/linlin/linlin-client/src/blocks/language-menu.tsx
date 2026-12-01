import { useI18n } from "@/i18n/i18n";
import type { Lang } from "@/i18n/messages";
import { Button } from "@monsieurtis/ui/components/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from "@monsieurtis/ui/components/dropdown-menu";
import { CheckIcon, LanguagesIcon } from "lucide-react";

const useLanguageChoices = () => {
    const { t } = useI18n();
    const choices: { value: Lang; label: string }[] = [
        { value: "fr", label: t.language.french },
        { value: "en", label: t.language.english },
    ];
    return choices;
};

/** The site's languages, as a section of another dropdown menu. */
export const LanguageMenuItems = () => {
    const { t, lang, setLang } = useI18n();
    const choices = useLanguageChoices();
    return (
        <>
            <DropdownMenuLabel className="font-normal text-muted-foreground">
                {t.language.label}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
                value={lang}
                onValueChange={(value) => setLang(value as Lang)}
            >
                {choices.map((choice) => (
                    <DropdownMenuRadioItem
                        key={choice.value}
                        value={choice.value}
                        lang={choice.value}
                    >
                        {choice.label}
                    </DropdownMenuRadioItem>
                ))}
            </DropdownMenuRadioGroup>
        </>
    );
};

/**
 * Header icon opening a menu of the site's languages, for signed-out
 * visitors (signed-in users find it in their account menu).
 */
export const LanguageMenu = () => {
    const { t, lang, setLang } = useI18n();
    const choices = useLanguageChoices();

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
