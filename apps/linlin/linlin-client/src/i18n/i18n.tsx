import { ApiError } from "@/api/http";
import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { FieldValues, Resolver } from "react-hook-form";
import type { Lang, Messages } from "./messages";
import { MESSAGES } from "./messages";

const STORAGE_KEY = "linlin.lang";

const isLang = (value: unknown): value is Lang =>
    typeof value === "string" && value in MESSAGES;

/** Saved choice, else the browser's language, else English. */
const initialLang = (): Lang => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (isLang(saved)) return saved;
    } catch {
        // Storage can be blocked: fall back to the browser's language.
    }
    return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
};

interface I18n {
    lang: Lang;
    setLang: (lang: Lang) => void;
    t: Messages;
}

const I18nContext = createContext<I18n | null>(null);

export const I18nProvider = ({ children }: { children: ReactNode }) => {
    const [lang, setLangState] = useState<Lang>(initialLang);

    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);

    const value = useMemo<I18n>(
        () => ({
            lang,
            t: MESSAGES[lang],
            setLang: (next) => {
                setLangState(next);
                try {
                    localStorage.setItem(STORAGE_KEY, next);
                } catch {
                    // Not remembered across visits; fine.
                }
            },
        }),
        [lang],
    );

    return (
        <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
    );
};

export const useI18n = (): I18n => {
    const i18n = useContext(I18nContext);
    if (!i18n) throw new Error("useI18n must be used inside <I18nProvider>");
    return i18n;
};

/** An ingredient's name in the site's language. */
export const ingredientLabel = (
    ingredient: Pick<Ingredient, "label" | "labelFr">,
    lang: Lang,
): string =>
    lang === "fr" ? (ingredient.labelFr ?? ingredient.label) : ingredient.label;

/** A unit as shown to the reader (stored values stay as they are). */
export const unitLabel = (unit: string, t: Messages): string =>
    (t.units as Record<string, string>)[unit] ?? unit;

/** The message to show for a failed request. */
export const apiErrorMessage = (error: Error, t: Messages): string => {
    if (error instanceof ApiError) {
        if (error.code && t.apiErrors[error.code]) {
            return t.apiErrors[error.code] ?? error.message;
        }
        if (error.status === 401) return t.apiErrors.signInRequired ?? "";
    }
    return error.message;
};

const translateErrors = (node: unknown, dictionary: Record<string, string>) => {
    if (typeof node !== "object" || node === null) return;
    for (const [key, value] of Object.entries(node)) {
        // `ref` is the DOM element: never walk into it.
        if (key === "ref") continue;
        if (key === "message" && typeof value === "string") {
            const translated = dictionary[value];
            if (translated) (node as Record<string, unknown>)[key] = translated;
        } else {
            translateErrors(value, dictionary);
        }
    }
};

/**
 * Wraps a resolver so the shared schemas' (English) validation messages are
 * shown in the site's language.
 */
export const useLocalizedResolver = <
    TValues extends FieldValues,
    TContext,
    TOutput,
>(
    resolver: Resolver<TValues, TContext, TOutput>,
): Resolver<TValues, TContext, TOutput> => {
    const { t } = useI18n();
    return useMemo<Resolver<TValues, TContext, TOutput>>(
        () => async (values, context, options) => {
            const result = await resolver(values, context, options);
            translateErrors(result.errors, t.validation);
            return result;
        },
        [resolver, t],
    );
};
