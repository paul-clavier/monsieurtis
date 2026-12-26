import { RAW_STORAGE } from "@/domain/injection-tokens";
import { parseCsv } from "@/utils/csv";
import { Inject, Injectable } from "@nestjs/common";
import type { RawStorage } from "./raw-storage.client";
import type { SourceFile } from "./source-file";
import { SourceFileMissingError } from "./source.error";

/** Reads the kept copies: no step but the first one needs the sources. */
@Injectable()
export class SourceReader {
    constructor(@Inject(RAW_STORAGE) private readonly storage: RawStorage) {}

    async read(file: SourceFile): Promise<Record<string, string>[]> {
        const content = await this.readText(file);
        return content === null ? [] : parseCsv(content);
    }

    async readJson<Content>(file: SourceFile): Promise<Content | null> {
        const content = await this.readText(file);
        return content === null ? null : (JSON.parse(content) as Content);
    }

    /** Null when the source doesn't have it. */
    async readText(file: SourceFile): Promise<string | null> {
        const content = await this.storage.get(file.key);
        if (content === null && !file.isOptional) {
            throw new SourceFileMissingError(file.key);
        }
        return content;
    }
}
