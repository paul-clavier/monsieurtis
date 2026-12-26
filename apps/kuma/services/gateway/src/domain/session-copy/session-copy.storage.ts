import type { SessionCopy, UserCopies } from "./session-copy.entity";

export interface SessionCopyStorage {
    findByUser: (userId: string) => Promise<UserCopies>;
    findOne: (userId: string, id: string) => Promise<SessionCopy | null>;

    readPart: (
        userId: string,
        id: string,
        offset: number,
    ) => Promise<Uint8Array | null>;
    /** False: there is one at this offset already. */
    addPart: (
        userId: string,
        id: string,
        offset: number,
        content: Uint8Array,
    ) => Promise<boolean>;

    readDetails: (userId: string, id: string) => Promise<Uint8Array | null>;
    /** Gives their tag. */
    saveDetails: (
        userId: string,
        id: string,
        content: Uint8Array,
    ) => Promise<string>;

    readKeyProof: (userId: string) => Promise<Uint8Array | null>;
    /** False: there is one already. */
    addKeyProof: (userId: string, content: Uint8Array) => Promise<boolean>;

    /** Leaves only that it was deleted. */
    delete: (userId: string, id: string) => Promise<void>;
    deleteByUser: (userId: string) => Promise<void>;
}
