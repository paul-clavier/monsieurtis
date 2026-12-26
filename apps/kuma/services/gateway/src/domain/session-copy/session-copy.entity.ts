/**
 * What a user's Kuma keeps online of a session: encrypted, only it can read it.
 * A conversation only gets longer, so each upload adds a part to its end.
 */
export interface SessionCopy {
    /** The session's own. */
    id: string;
    /** Where each part starts, in order. */
    parts: number[];
    /** Where the next one goes: the size of all of them. */
    offset: number;
    /** Changes with the details (title, dates…). `null`: there are none yet. */
    detailsTag: string | null;
    /** Nothing else is left of it. The user's other computers are told so. */
    deleted: boolean;
}

export interface UserCopies {
    /** Something that tells the user's recovery key from a wrong one. */
    hasKeyProof: boolean;
    sessions: SessionCopy[];
    /** Of everything, in bytes. */
    size: number;
}

const MB = 1024 * 1024;
export const MAX_PART_SIZE = 5 * MB;
export const MAX_DETAILS_SIZE = 64 * 1024;
/** Of all that a user has. */
export const MAX_TOTAL_SIZE = 2048 * MB;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** They become names in the bucket. */
export const isUuid = (id: string): boolean => UUID.test(id);
