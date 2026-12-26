import type { Arch } from "@/domain/release/release.entity";
import { isArch } from "@/domain/release/release.entity";
import type { PendingSignIn } from "@/domain/release/sign-in.client";

/** `__Host-`: only this very host can set it, over HTTPS. */
export const PENDING_COOKIE = "__Host-kuma-download";

export interface PendingDownload extends PendingSignIn {
    arch: Arch;
}

export const writePending = ({ state, verifier, arch }: PendingDownload) =>
    [arch, state, verifier].join(".");

export const readPending = (
    cookies: string | undefined,
): PendingDownload | null => {
    const value = cookies
        ?.split(/;\s*/)
        .find((cookie) => cookie.startsWith(`${PENDING_COOKIE}=`))
        ?.slice(PENDING_COOKIE.length + 1);
    const [arch, state, verifier] = value?.split(".") ?? [];
    return isArch(arch) && state && verifier ? { arch, state, verifier } : null;
};
