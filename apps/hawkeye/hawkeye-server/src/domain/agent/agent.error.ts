import { DomainError, LimitError } from "@/utils/errors";
import type { QuestionStart } from "./agent-question.repository";

const REASONS: Record<Exclude<QuestionStart, "started">, string> = {
    "visitor-limit":
        "You asked all your questions for today. Come back tomorrow.",
    "day-limit":
        "Everyone's questions for today are used up. Come back tomorrow.",
    busy: "Your last question isn't answered yet.",
};

export class TooManyQuestionsError extends LimitError {
    constructor(reason: Exclude<QuestionStart, "started">) {
        super(REASONS[reason]);
    }
}

/** Not a SELECT, or one that we don't let through. Its message is for the agent. */
export class SqlRefusedError extends DomainError {
    constructor(message: string) {
        super("SqlRefused", message);
    }
}

/** What Postgres said of it. */
export class SqlFailedError extends DomainError {
    constructor(message: string) {
        super("SqlFailed", message);
    }
}
