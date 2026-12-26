/**
 * The files of the sources, kept unchanged: the database can be built again if
 * a source disappears.
 */
export interface RawStorage {
    put: (key: string, content: string) => Promise<void>;
    /** Null when it was never kept. */
    get: (key: string) => Promise<string | null>;
}
