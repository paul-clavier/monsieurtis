export interface QuestionLimits {
    perVisitor: number;
    perDay: number;
}

export type QuestionStart = "started" | "visitor-limit" | "day-limit" | "busy";

export interface AgentQuestionRepository {
    /** Counts it, if the limits allow it. */
    start: (
        question: { visitor: string; tokenHash: string },
        limits: QuestionLimits,
    ) => Promise<QuestionStart>;
    /** Takes one of its queries. False once it is over, too old, or had them all. */
    takeQuery: (tokenHash: string, most: number) => Promise<boolean>;
    finish: (tokenHash: string) => Promise<void>;
}
