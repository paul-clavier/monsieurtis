import { expect, it } from "vitest";
import { toAddress } from "./address";

it.each([
    ["https://example.com/a", "https://example.com/a"],
    ["example.com", "https://example.com"],
    ["localhost:3000/x", "http://localhost:3000/x"],
    ["app.localhost", "http://app.localhost"],
    ["how to cook rice", "https://duckduckgo.com/?q=how%20to%20cook%20rice"],
    ["javascript:alert(1)", "https://duckduckgo.com/?q=javascript%3Aalert(1)"],
    [
        "file:///etc/passwd",
        "https://duckduckgo.com/?q=file%3A%2F%2F%2Fetc%2Fpasswd",
    ],
    ["  ", null],
])("%s goes to %s", (typed, address) => expect(toAddress(typed)).toBe(address));
