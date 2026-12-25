/**
 * The files given with a message. They are kept next to the session, and the
 * message ends with where they are: that is all that is stored of them.
 */
const START = "<attached_files>\n";
const END = "\n</attached_files>";

/** One file. */
export const MAX_FILE = 10 * 1024 * 1024;
/** All those of a message. */
export const MAX_FILES_SIZE = 20 * 1024 * 1024;
export const MAX_FILES = 10;

export const withFiles = (text: string, paths: string[]): string =>
    paths.length === 0
        ? text
        : `${text}${text && "\n\n"}${START}${paths.join("\n")}${END}`;

export const splitFiles = (
    message: string,
): { text: string; files: string[] } => {
    const at = message.lastIndexOf(START);
    // Pi writes under a message how it resized its images.
    const end = message.replace(/(\s*\[Image[^\]\n]*\])+\s*$/, "").length;
    if (at < 0 || !message.slice(0, end).endsWith(END))
        return { text: message, files: [] };
    return {
        text: message.slice(0, at).trimEnd(),
        files: message.slice(at + START.length, end - END.length).split("\n"),
    };
};

/** A message back in the box it was written in. */
export const asTyped = (message: string): string => {
    const { text, files } = splitFiles(message);
    return [text, ...files].filter(Boolean).join("\n");
};
