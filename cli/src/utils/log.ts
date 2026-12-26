const COLORS = {
    green: "\x1b[32m",
    cyan: "\x1b[36m",
    magenta: "\x1b[35m",
    yellow: "\x1b[33m",
    red: "\x1b[31m",
    dim: "\x1b[2m",
    reset: "\x1b[0m",
} as const;

export type Color = Exclude<keyof typeof COLORS, "reset">;

/** Not in a pipe or a file. `NO_COLOR` turns them off, `FORCE_COLOR` on. */
const colored = process.env.NO_COLOR
    ? false
    : Boolean(process.env.FORCE_COLOR) || process.stdout.isTTY;

export const paint = (color: Color, text: string): string =>
    colored ? `${COLORS[color]}${text}${COLORS.reset}` : text;

export const info = (message: string): void =>
    console.log(`${paint("cyan", "tis")} ${message}`);

export const error = (message: string): void =>
    console.error(`${paint("red", "tis")} ${message}`);
