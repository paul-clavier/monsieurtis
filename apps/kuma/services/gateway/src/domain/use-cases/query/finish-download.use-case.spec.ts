import type { ReleaseStorage } from "@/domain/release/release.storage";
import type { SignInClient } from "@/domain/release/sign-in.client";
import { expect, it, vi } from "vitest";
import { FetchDownloadLinkUseCase } from "./fetch-download-link.use-case";
import { FinishDownloadUseCase } from "./finish-download.use-case";

const setUp = (allowed = true) => {
    const createLink = vi.fn<ReleaseStorage["createLink"]>(() =>
        Promise.resolve("https://files/kuma"),
    );
    const releases: ReleaseStorage = {
        findLatest: () =>
            Promise.resolve({
                version: "1.2.3",
                sha256: { arm64: "a", x64: "b" },
            }),
        createLink,
    };
    const finish = vi.fn<SignInClient["finish"]>(() =>
        allowed ? Promise.resolve() : Promise.reject(new Error("refused")),
    );
    const signIn: SignInClient = {
        start: () => ({ url: "", pending: { state: "", verifier: "" } }),
        finish,
    };
    return {
        createLink,
        finish,
        download: new FinishDownloadUseCase(signIn, releases),
        link: new FetchDownloadLinkUseCase(releases),
    };
};
const pending = { state: "s", verifier: "v" };

it("gives the last version to someone who signed in", async () => {
    const { download, finish, createLink } = setUp();
    expect(
        await download.execute({ code: "c", state: "s", pending, arch: "x64" }),
    ).toBe("https://files/kuma");
    expect(finish).toHaveBeenCalledWith("c", "v");
    expect(createLink).toHaveBeenCalledWith("1.2.3", "x64");
});

it("gives nothing to someone else", async () => {
    const other = setUp();
    await expect(
        other.download.execute({
            code: "c",
            state: "another",
            pending,
            arch: "x64",
        }),
    ).rejects.toThrow("could not be verified");
    expect(other.finish).not.toHaveBeenCalled();
    expect(other.createLink).not.toHaveBeenCalled();

    const refused = setUp(false);
    await expect(
        refused.download.execute({
            code: "c",
            state: "s",
            pending,
            arch: "x64",
        }),
    ).rejects.toThrow("refused");
    expect(refused.createLink).not.toHaveBeenCalled();
});

it("only links to a release", async () => {
    const { link, createLink } = setUp();
    for (const port of [
        { version: "../../users/x", arch: "arm64" },
        { version: "1.2.3", arch: "../x64" },
        { version: "latest", arch: "x64" },
    ])
        await expect(link.execute(port)).rejects.toThrow("no such version");
    expect(createLink).not.toHaveBeenCalled();
});
