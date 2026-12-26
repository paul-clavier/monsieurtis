import type {
    ImportIssue,
    ImportReport,
} from "@/domain/import-run/import-run.repository";
import { RAW_STORAGE, SOURCE_CLIENT } from "@/domain/injection-tokens";
import type { RawStorage } from "@/domain/source/raw-storage.client";
import { allSourceFiles, pointSourceFiles } from "@/domain/source/source-file";
import type { SourceClient } from "@/domain/source/source.client";
import {
    SourceFileShrankError,
    SourceUnavailableError,
} from "@/domain/source/source.error";
import { runPool } from "@/utils/pool";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface SeasonsPort {
    from: number;
    to: number;
    /** "2026-12-26" */
    today: string;
}

export type FetchSourcesPort = SeasonsPort & {
    /** The largest files, that only the points need. */
    withPoints: boolean;
};

const DOWNLOADS_AT_ONCE = 3;
/** Below this part of its former size, a file is taken for a broken one. */
const SMALLEST_PART = 0.9;

/** Keeps a copy of every file of the sources that isn't there yet. */
@Injectable()
export class FetchSourcesUseCase implements UseCase<
    FetchSourcesPort,
    ImportReport
> {
    constructor(
        @Inject(SOURCE_CLIENT) private readonly sources: SourceClient,
        @Inject(RAW_STORAGE) private readonly storage: RawStorage,
    ) {}

    async execute({
        from,
        to,
        today,
        withPoints,
    }: FetchSourcesPort): Promise<ImportReport> {
        const files = [
            ...allSourceFiles(from, to, today),
            ...(withPoints ? pointSourceFiles(from, to) : []),
        ];
        // Shared by several seasons.
        const known = new Set<string>();
        const issues: ImportIssue[] = [];
        let rowsLoaded = 0;
        const distinct = files.filter(
            ({ key }) => !known.has(key) && known.add(key),
        );
        await runPool(distinct, DOWNLOADS_AT_ONCE, async (file) => {
            const kept = await this.storage.get(file.key);
            if (kept !== null && !file.isLive) return;
            const content = await this.sources.fetch(file);
            if (content === null) {
                if (!file.isOptional) {
                    throw new SourceUnavailableError(file.key, "not found");
                }
                issues.push({ kind: "not-at-source", key: file.key });
                return;
            }
            if (kept === content) return;
            if (
                kept &&
                !file.canShrink &&
                content.length < kept.length * SMALLEST_PART
            ) {
                if (file.isWiki) {
                    issues.push({ kind: "broken-page", key: file.key });
                    return;
                }
                throw new SourceFileShrankError(
                    file.key,
                    kept.length,
                    content.length,
                );
            }
            await this.storage.put(file.key, content);
            rowsLoaded++;
        });
        return { rowsRead: distinct.length, rowsLoaded, issues };
    }
}
