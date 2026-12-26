import type { SourceFile } from "./source-file";

/** The websites the data comes from. */
export interface SourceClient {
    /** Null when the source doesn't have this file. */
    fetch: (file: SourceFile) => Promise<string | null>;
}
