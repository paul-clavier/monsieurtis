/** "L. 3262-1" → "L3262-1", as LEGI writes it. */
export const articleKey = (number: string): string =>
    number.replace(/[\s.]/g, "").replace(/-$/, "");

export const ARTICLE_NUMBER = String.raw`(?:[LRD]\. ?(?:O\. ?)?)?\d+(?:-\d+)*(?: (?:bis|ter|quater|[A-Z](?![\p{L}’]|\. ?\d)))?`;

/** The numbers of the articles of law that a text names. */
export const articleReferences = (text: string): string[] =>
    [
        ...text.matchAll(
            new RegExp(String.raw`\b[Aa]rticles? (${ARTICLE_NUMBER})`, "g"),
        ),
    ].map(([, number]) => articleKey(number!));
