import type { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";

/** Runs SQL that we didn't write. Its implementation must only ever read. */
export interface SqlReader {
    isAvailable: boolean;
    read: (sql: string) => Promise<SqlRows>;
}
