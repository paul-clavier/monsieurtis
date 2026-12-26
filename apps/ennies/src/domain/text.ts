/** One typography for every source, so that a quoted word is found where it is quoted from. */
export const tidy = (text: string): string =>
    text
        .replace(/[\u00a0\u202f\u2009\s]+/g, " ")
        .replace(/[\u2010\u2011]/g, "-")
        .replace(/\u00ad/g, "")
        .replace(/['‘]/g, "’")
        .normalize("NFC")
        .trim();

/** The opposite, to show a text: a quote or a number is not cut from its sign. */
export const typeset = (text: string): string =>
    text.replace(/« /g, "«\u00a0").replace(/ ([»;:?!%°])/g, "\u00a0$1");
