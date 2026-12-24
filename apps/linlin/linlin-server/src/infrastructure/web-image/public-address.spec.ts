import { describe, expect, it } from "vitest";
import { isPublicAddress } from "./public-address";

describe("isPublicAddress", () => {
    it.each([
        "8.8.8.8",
        "104.20.23.154",
        "2606:4700:10::6814:179a",
        "::ffff:8.8.8.8",
    ])("%s is public", (ip) => {
        expect(isPublicAddress(ip)).toBe(true);
    });

    it.each([
        "127.0.0.1",
        "10.1.2.3",
        "172.16.0.1",
        "172.31.255.255",
        "192.168.1.1",
        "169.254.169.254",
        "100.64.0.1",
        "0.0.0.0",
        "224.0.0.1",
        "255.255.255.255",
        "::",
        "::1",
        "::ffff:127.0.0.1",
        "::ffff:7f00:1",
        "::127.0.0.1",
        "fc00::1",
        "fd12:3456::1",
        "fe80::1",
        "ff02::1",
        "64:ff9b::a00:1",
        "2001:db8::1",
        "not an ip",
    ])("%s is not public", (ip) => {
        expect(isPublicAddress(ip)).toBe(false);
    });

    it("keeps 172.32.0.0 public, just past the private /12", () => {
        expect(isPublicAddress("172.32.0.1")).toBe(true);
    });
});
