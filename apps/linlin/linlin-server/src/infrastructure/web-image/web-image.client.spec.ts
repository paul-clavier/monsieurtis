import { PhotoDownloadError } from "@/domain/setup-photo/setup-photo.error";
import { describe, expect, it } from "vitest";
import { WebImageDownloadClient } from "./web-image.client";

const client = new WebImageDownloadClient();

describe("WebImageDownloadClient", () => {
    it.each([
        "http://example.com/a.jpg",
        "https://example.com:8443/a.jpg",
        "https://user:pass@example.com/a.jpg",
        "https://127.0.0.1/a.jpg",
        "https://[::1]/a.jpg",
        "https://169.254.169.254/latest/meta-data",
        "https://localhost/a.jpg",
        "file:///etc/passwd",
        "not a url",
    ])("refuses %s without connecting", async (url) => {
        await expect(client.download(url, 1024)).rejects.toBeInstanceOf(
            PhotoDownloadError,
        );
    });

    it("refuses a name that resolves to a private address", async () => {
        // localtest.me and its subdomains resolve to 127.0.0.1.
        await expect(
            client.download("https://a.localtest.me/a.jpg", 1024),
        ).rejects.toThrow(/not a public address|could not connect/);
    });
});
