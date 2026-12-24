import type { Group, Profile, Skill } from "./types";

/** What the app on a computer decides for the server too. */
export interface RemoteSetup {
    openrouterKey: string | null;
    model: string;
    profiles: Profile[];
    groups: Group[];
    skills: Skill[];
}
