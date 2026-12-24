/** What was typed in the address bar, as an address: or as a search. */
export const toAddress = (typed: string): string | null => {
    const text = typed.trim();
    if (!text) return null;
    if (/^https?:\/\//i.test(text)) return URL.canParse(text) ? text : null;
    const local =
        /^(localhost|127\.0\.0\.1|\[::1\]|[\w-]+\.localhost)([:/]|$)/i;
    if (local.test(text)) return `http://${text}`;
    if (/^[^\s/]+\.[a-z]{2,}([:/?#]|$)/i.test(text) && !text.includes("@"))
        return `https://${text}`;
    return `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
};
