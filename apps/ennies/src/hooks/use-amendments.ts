import { useMemo } from "react";
import type {
    Amendment,
    AmendmentWords,
    Dossier,
    FullAmendment,
    LawArticle,
} from "../domain/dossier.entity.ts";
import { useFiles } from "./use-data.ts";

const NONE: never[] = [];

/** The list of a bill's amendments: thousands, for a finance bill. */
export const useAmendments = ({ id, amendmentCount }: Dossier): Amendment[] => {
    const files = useFiles<Amendment[]>(
        amendmentCount ? [`${id}/amendments`] : NONE,
    );
    return files && "data" in files ? (files.data[0] ?? NONE) : NONE;
};

export interface Chosen {
    ready: boolean;
    error: string | null;
    amendments: FullAmendment[];
    /** The articles that amendments change, and that the bill doesn't. */
    law: LawArticle[];
}

/** The words of some amendments, and the law that they change. */
export const useChosen = ({ id }: Dossier, chosen: Amendment[]): Chosen => {
    const numbers = [...new Set(chosen.flatMap((a) => a.file ?? []))];
    const words = useFiles<Record<string, AmendmentWords>>(
        numbers.map((n) => `${id}/words-${n}`),
    );
    const law = useFiles<LawArticle[]>(chosen.length ? [`${id}/law`] : NONE);
    return useMemo(() => {
        const failed = [words, law].find((file) => file && "error" in file);
        if (!words || !law || !("data" in words) || !("data" in law))
            return {
                ready: false,
                error: failed && "error" in failed ? failed.error : null,
                amendments: NONE,
                law: NONE,
            };
        const all = Object.assign({}, ...words.data) as Record<
            string,
            AmendmentWords
        >;
        return {
            ready: true,
            error: null,
            law: law.data[0] ?? NONE,
            amendments: chosen.map((a) => ({
                dispositif: [],
                summary: [],
                ...all[a.id],
                ...a,
            })),
        };
    }, [words, law, chosen]);
};
