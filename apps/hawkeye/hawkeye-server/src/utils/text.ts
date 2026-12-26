const NOT_DECOMPOSED: Record<string, string> = {
    ø: "o",
    ł: "l",
    đ: "d",
    ð: "d",
    ß: "ss",
    æ: "ae",
};

/** Same key for "Kitzbühel", "kitzbuhel" and "KITZBUHEL". */
export function toKey(value: string): string {
    return value
        .toLowerCase()
        .replace(/[øłđðßæ]/g, (char) => NOT_DECOMPOSED[char]!)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}
