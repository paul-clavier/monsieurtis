import { describe, expect, it, vi } from "vitest";
import { keepsCookies } from "./request";

vi.mock("@tanstack/react-start/server", () => ({ getRequestHeader: vi.fn() }));

describe("keepsCookies", () => {
    it.each([
        ["csrf_token_fb4f=8L", true],
        ["ory_kratos_session=a; csrf_token_fb4f=8L", true],
        ["", false],
        ["ory_kratos_session=a", false],
        ["not_csrf_token_fb4f=8L", false],
    ])("%s: %s", (header, expected) => {
        expect(keepsCookies(header)).toBe(expected);
    });
});
