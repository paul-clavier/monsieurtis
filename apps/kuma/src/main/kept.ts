/**
 * Asks once, and answers with that for `ms`. Another `key` is another question,
 * and what failed is asked again.
 */
export const keptFor = <T>(ms: number, ask: (key: string) => Promise<T>) => {
    let last: { key: string; at: number; answer: Promise<T> } | null = null;
    return (key = ""): Promise<T> => {
        if (last?.key === key && Date.now() - last.at < ms) return last.answer;
        const asked = { key, at: Date.now(), answer: ask(key) };
        last = asked;
        asked.answer.catch(() => {
            if (last === asked) last = null;
        });
        return asked.answer;
    };
};
