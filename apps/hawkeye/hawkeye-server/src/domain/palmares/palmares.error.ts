import { ObjectNotFoundError } from "@/utils/errors";

export class TournamentNotFoundError extends ObjectNotFoundError<{
    season: number;
    slug: string;
}> {
    constructor(season: number, slug: string) {
        super("Tournament", { season, slug });
    }
}
