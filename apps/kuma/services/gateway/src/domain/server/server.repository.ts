export interface ServerRepository {
    isLinked: (name: string) => Promise<boolean>;
    link: (name: string, userId: string) => Promise<void>;
    /** Does nothing to a server that is someone else's. */
    unlink: (name: string, userId: string) => Promise<void>;
}
