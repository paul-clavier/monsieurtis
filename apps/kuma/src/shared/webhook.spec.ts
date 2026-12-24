import { expect, it } from "vitest";
import { webhookUrl } from "./webhook";

const SECRET = "abcdefghijklmnopqrstuvwxyz012345";

it("names the server in the token, for MonsieurTis to find it", () => {
    // The public service reads the same one in its own test.
    expect(webhookUrl("https://ann--kuma-kuma-web.modal.run", SECRET)).toBe(
        "https://kuma.monsieurtis.com/webhooks/YW5uLS1rdW1hLWt1bWEtd2ViLmFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6MDEyMzQ1",
    );
});

it("calls another server where it is", () => {
    expect(webhookUrl("http://127.0.0.1:8000", SECRET)).toBe(
        `http://127.0.0.1:8000/webhooks/${SECRET}`,
    );
});
