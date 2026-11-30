import { ObjectNotFoundError } from "@/utils/errors";
import { SetupView } from "@monsieurtis/linlin-interfaces/domain/setup-view.entity";

export class SetupViewNotFoundError extends ObjectNotFoundError<
    Pick<SetupView, "id">
> {
    constructor(identifiers: Partial<Pick<SetupView, "id">>) {
        super("SetupView", identifiers);
    }
}
