import { RANKING_REPOSITORY } from "@/domain/injection-tokens";
import { Inject, Injectable } from "@nestjs/common";
import { type LiveRanking, toLiveRanking } from "./live-ranking";
import type { RankingRepository } from "./ranking.repository";

/** Since the archive stopped, no source ranks more players. */
const PLAYERS = 150;
/** The data changes once a day, and each filter asks for it again. */
const KEPT_MS = 5 * 60_000;

@Injectable()
export class LiveRankingService {
    private kept: { ranking: Promise<LiveRanking>; until: number } | null =
        null;

    constructor(
        @Inject(RANKING_REPOSITORY)
        private readonly rankings: RankingRepository,
    ) {}

    get(today: string): Promise<LiveRanking> {
        if (!this.kept || this.kept.until < Date.now()) {
            const ranking = this.compute(today);
            this.kept = { ranking, until: Date.now() + KEPT_MS };
            // A failure isn't kept.
            ranking.catch(() => (this.kept = null));
        }
        return this.kept.ranking;
    }

    private async compute(today: string): Promise<LiveRanking> {
        const date = await this.rankings.findLastDate();
        if (!date) return { officialDate: today, date: today, players: [] };
        const until = today > date ? today : date;
        const players = await this.rankings.findResults(date, PLAYERS, until);
        return toLiveRanking(date, today, players);
    }
}
