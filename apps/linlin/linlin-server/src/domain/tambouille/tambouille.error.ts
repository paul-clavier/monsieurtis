import { ObjectNotFoundError } from "@/utils/errors";
import { Tambouille } from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";

export class TambouilleNotFoundError extends ObjectNotFoundError<
    Pick<Tambouille, "id">
> {
    constructor(identifiers: Partial<Pick<Tambouille, "id">>) {
        super("Tambouille", identifiers);
    }
}
