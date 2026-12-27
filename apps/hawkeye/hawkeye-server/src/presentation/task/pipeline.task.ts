import type {
    ImportReport,
    ImportRunRepository,
} from "@/domain/import-run/import-run.repository";
import { IMPORT_RUN_REPOSITORY } from "@/domain/injection-tokens";
import {
    FetchSourcesUseCase,
    type SeasonsPort,
} from "@/domain/use-cases/mutate/fetch-sources.use-case";
import { ImportMatchesUseCase } from "@/domain/use-cases/mutate/import-matches.use-case";
import { ImportPlayersUseCase } from "@/domain/use-cases/mutate/import-players.use-case";
import { ImportPointsUseCase } from "@/domain/use-cases/mutate/import-points.use-case";
import { ImportRankingsUseCase } from "@/domain/use-cases/mutate/import-rankings.use-case";
import { RefreshRecordsUseCase } from "@/domain/use-cases/mutate/refresh-records.use-case";
import { CheckRankingsUseCase } from "@/domain/use-cases/query/check-rankings.use-case";
import { Inject, Injectable, Logger } from "@nestjs/common";

/** In the order they run: each needs those before it. */
export const STEPS = [
    "fetch",
    "players",
    "rankings",
    "matches",
    "points",
    "records",
    "check",
] as const;
export type Step = (typeof STEPS)[number];

const CHECKED_PLAYERS = 50;

/** Runs the steps of an import, and keeps a trace of each. */
@Injectable()
export class PipelineTask {
    private readonly logger = new Logger(PipelineTask.name);

    constructor(
        @Inject(IMPORT_RUN_REPOSITORY)
        private readonly runs: ImportRunRepository,
        private readonly fetchSources: FetchSourcesUseCase,
        private readonly importPlayers: ImportPlayersUseCase,
        private readonly importRankings: ImportRankingsUseCase,
        private readonly importMatches: ImportMatchesUseCase,
        private readonly importPoints: ImportPointsUseCase,
        private readonly refreshRecords: RefreshRecordsUseCase,
        private readonly checkRankings: CheckRankingsUseCase,
    ) {}

    async run(steps: Step[], seasons: SeasonsPort): Promise<void> {
        for (const step of STEPS.filter((name) => steps.includes(name))) {
            const id = await this.runs.start(
                step,
                `${seasons.from}-${seasons.to}`,
            );
            const startedAt = Date.now();
            try {
                const report = await this.runStep(step, seasons, steps);
                await this.runs.succeed(id, report);
                const seconds = Math.round((Date.now() - startedAt) / 1000);
                this.logger.log(
                    `${step}: ${report.rowsRead} read, ${report.rowsLoaded} loaded, ${summarize(report)}, ${seconds} s`,
                );
            } catch (error) {
                await this.runs.fail(id, String(error));
                throw error;
            }
        }
        await this.runs.cleanUp();
    }

    private runStep(
        step: Step,
        seasons: SeasonsPort,
        steps: Step[],
    ): Promise<ImportReport> {
        switch (step) {
            case "fetch":
                return this.fetchSources.execute({
                    ...seasons,
                    withPoints: steps.includes("points") || steps.length === 1,
                });
            case "players":
                return this.importPlayers.execute();
            case "rankings":
                return this.importRankings.execute(seasons);
            case "matches":
                return this.importMatches.execute(seasons);
            case "points":
                return this.importPoints.execute(seasons);
            case "records":
                return this.refreshRecords.execute();
            case "check":
                return this.check();
        }
    }

    private async check(): Promise<ImportReport> {
        const report = await this.checkRankings.execute({
            top: CHECKED_PLAYERS,
        });
        for (const line of report.accuracy) {
            this.logger.log(
                `${line.date}: ${line.exact} exact and ${line.close} within 1% of ${line.players}, ${line.averageGap} points off on average, ${line.incomplete} with unknown points`,
            );
        }
        return report;
    }
}

function summarize({ issues }: ImportReport): string {
    if (issues.length === 0) return "no issue";
    const counts = new Map<string, number>();
    for (const { kind } of issues) {
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    return [...counts].map(([kind, count]) => `${count} ${kind}`).join(", ");
}
