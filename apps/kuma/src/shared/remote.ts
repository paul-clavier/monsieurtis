import type { Group, Profile, Skill } from "./types";

/** Raised when the server needs an update to understand the app. */
export const REMOTE_VERSION = 4;

/** What the app on a computer decides for the server too. */
export interface RemoteSetup {
    openrouterKey: string | null;
    model: string;
    profiles: Profile[];
    groups: Group[];
    skills: Skill[];
}
