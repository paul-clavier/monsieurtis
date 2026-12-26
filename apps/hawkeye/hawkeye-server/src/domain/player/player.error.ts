import { ObjectNotFoundError } from "@/utils/errors";

export class PlayerNotFoundError extends ObjectNotFoundError<{ id: number }> {
    constructor(id: number) {
        super("Player", { id });
    }
}
