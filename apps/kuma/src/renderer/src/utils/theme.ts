/** How the window looks. Kept by the window itself: nothing else needs it. */
import { useSyncExternalStore } from "react";

export const THEMES = { system: "System", light: "Light", dark: "Dark" };
export type Theme = keyof typeof THEMES;

/** Each is a `data-color` of `styles.css`. `swatch` is what stands for it. */
export const COLORS = {
    neutral: { name: "Neutral", swatch: "oklch(0.6 0 0)" },
    pink: { name: "Pink", swatch: "oklch(0.76 0.12 330)" },
    blue: { name: "Blue", swatch: "oklch(0.6 0.16 255)" },
    orange: { name: "Orange / Brown", swatch: "oklch(0.62 0.14 52)" },
    green: { name: "Green", swatch: "oklch(0.6 0.13 153)" },
    red: { name: "Red", swatch: "oklch(0.57 0.19 24)" },
    yellow: { name: "Yellow / Eggshell", swatch: "oklch(0.87 0.12 93)" },
};
export type Color = keyof typeof COLORS;

export interface Look {
    theme: Theme;
    dark: boolean;
    color: Color;
}

const THEME = "theme";
const colorKey = (dark: boolean) => `color:${dark ? "dark" : "light"}`;

const isOne = <T extends object>(all: T, value: string | null) =>
    value !== null && Object.hasOwn(all, value);

const system = window.matchMedia("(prefers-color-scheme: dark)");

/** Light and dark have a colour each: what suits one rarely suits the other. */
const read = (): Look => {
    const savedTheme = localStorage.getItem(THEME);
    const theme = isOne(THEMES, savedTheme) ? (savedTheme as Theme) : "system";
    const dark = theme === "system" ? system.matches : theme === "dark";
    const saved = localStorage.getItem(colorKey(dark));
    const color = isOne(COLORS, saved)
        ? (saved as Color)
        : dark
          ? "neutral"
          : "pink";
    return { theme, dark, color };
};

let look = read();
const listeners = new Set<() => void>();

const apply = () => {
    look = read();
    const root = document.documentElement;
    root.classList.toggle("dark", look.dark);
    root.dataset.color = look.color;
    for (const listener of listeners) listener();
};

/** Called once, before anything is drawn. */
export const followTheme = () => {
    system.addEventListener("change", apply);
    apply();
};

export const setTheme = (theme: Theme) => {
    localStorage.setItem(THEME, theme);
    apply();
};

/** For the theme that shows now. */
export const setColor = (color: Color) => {
    localStorage.setItem(colorKey(look.dark), color);
    apply();
};

export const useLook = (): Look =>
    useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => look,
    );
