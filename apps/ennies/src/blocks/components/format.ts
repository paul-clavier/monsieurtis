export const day = (date: string): string =>
    new Date(date).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });

export const count = (n: number, word: string): string =>
    `${n.toLocaleString("fr-FR")} ${word}${n > 1 ? "s" : ""}`;
