import { toKey } from "@/utils/text";

/**
 * Whether two sources name the same player: "N Djokovic", "Novak Djokovic",
 * "Djokovic N". Only meant for two names of one known match, never to look for
 * a player among all.
 */
export function isSamePlayer(a: string, b: string): boolean {
    const [left, right] = [words(a), words(b)];
    if (left.length === 0 || right.length === 0) return false;
    if (left.join("") === right.join("")) return true;
    const shared = left.filter(
        (word) => word.length > 1 && right.includes(word),
    );
    if (shared.length === 0) return false;
    const rest = (all: string[]) =>
        all.filter((word) => !shared.includes(word));
    const [restLeft, restRight] = [rest(left), rest(right)];
    if (restLeft.length === 0 || restRight.length === 0) return true;
    // What isn't shared must at least start alike: "n" and "novak".
    return restLeft.some((x) =>
        restRight.some((y) => x.startsWith(y) || y.startsWith(x)),
    );
}

const words = (name: string) => toKey(name).split(" ").filter(Boolean);
