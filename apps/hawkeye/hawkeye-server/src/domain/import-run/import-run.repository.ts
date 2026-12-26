export interface ImportIssue {
    kind: string;
    key: string;
    detail?: string;
}

export interface ImportReport {
    rowsRead: number;
    rowsLoaded: number;
    /** What could not be placed, to look at by hand. */
    issues: ImportIssue[];
}

export interface ImportRunRepository {
    /** `seasons`: those it is about, "2000-2026". */
    start: (step: string, seasons: string) => Promise<number>;
    succeed: (id: number, report: ImportReport) => Promise<void>;
    fail: (id: number, error: string) => Promise<void>;
    /** Frees the space of replaced rows: the database sleeps too much to. */
    cleanUp: () => Promise<void>;
}
