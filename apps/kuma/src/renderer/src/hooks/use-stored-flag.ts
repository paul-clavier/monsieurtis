import { useState } from "react";

/** A choice about the window, remembered on this computer. */
export const useStoredFlag = (key: string, initial: boolean) => {
    const [value, setValue] = useState(
        () => (localStorage.getItem(key) ?? String(initial)) === "true",
    );
    const store = (next: boolean) => {
        localStorage.setItem(key, String(next));
        setValue(next);
    };
    return [value, store] as const;
};
