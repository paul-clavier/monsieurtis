import type { Arch, Release } from "./release.entity";

export interface ReleaseStorage {
    findLatest: () => Promise<Release | null>;
    /** An address that gives the disk image to whoever has it, for a few minutes. */
    createLink: (version: string, arch: Arch) => Promise<string>;
}
