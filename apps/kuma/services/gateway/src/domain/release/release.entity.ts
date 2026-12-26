export const ARCHS = ["arm64", "x64"] as const;
/** The kind of Mac. */
export type Arch = (typeof ARCHS)[number];

/** A version of the app that people can install. */
export interface Release {
    version: string;
    /** Of the disk image of each kind of Mac. */
    sha256: Record<Arch, string>;
}

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;

export const isVersion = (value: unknown): value is string =>
    typeof value === "string" && VERSION.test(value);

export const isArch = (value: unknown): value is Arch =>
    ARCHS.some((arch) => arch === value);

export const imageName = (arch: Arch) => `Kuma-${arch}.dmg`;
