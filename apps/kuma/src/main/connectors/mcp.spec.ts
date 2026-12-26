import { MCP_REDIRECT_URL } from "#shared/types";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { Store } from "../store";
import {
    accessOf,
    accountIn,
    GOOGLE_CLIENT,
    McpConnectors,
    toolPrefix,
} from "./mcp";

const cipher = {
    encrypt: (text: string) => Buffer.from(text),
    decrypt: (data: Uint8Array) => Buffer.from(data).toString(),
};
const drive = {
    name: "Google Drive",
    url: "https://drivemcp.googleapis.com/mcp/v1self",
};

/** Google, as it is: anyone connects, and only calls need the sign-in. */
const google = (request: Request, body: string): Response => {
    const { hostname, pathname } = new URL(request.url);
    if (hostname === "oauth2.googleapis.com")
        return Response.json({
            access_token: "access",
            refresh_token: "refresh",
            token_type: "Bearer",
            expires_in: 3600,
            id_token: `e30.${Buffer.from('{"email":"ann@example.com"}').toString("base64url")}.x`,
        });
    if (pathname.startsWith("/.well-known/oauth-protected-resource"))
        return Response.json({
            resource: drive.url,
            authorization_servers: ["https://accounts.google.com/"],
            scopes_supported: ["https://www.googleapis.com/auth/drive"],
        });
    if (hostname === "accounts.google.com")
        return Response.json({
            issuer: "https://accounts.google.com",
            authorization_endpoint:
                "https://accounts.google.com/o/oauth2/v2/auth",
            token_endpoint: "https://oauth2.googleapis.com/token",
            response_types_supported: ["code"],
            code_challenge_methods_supported: ["S256"],
        });
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const { id, method } = JSON.parse(body) as { id?: number; method: string };
    if (id === undefined) return new Response(null, { status: 202 });
    return Response.json({
        jsonrpc: "2.0",
        id,
        result:
            method === "initialize"
                ? {
                      protocolVersion: "2025-06-18",
                      capabilities: { tools: {} },
                      serverInfo: { name: "Drive", version: "1" },
                  }
                : {
                      tools: [
                          {
                              name: "search_files",
                              inputSchema: { type: "object" },
                          },
                      ],
                  },
    });
};

afterEach(() => vi.unstubAllGlobals());

it.each([
    ["a client from Settings", true],
    ["a client given with the first connector", false],
])("signs in to Google with %s", async (_name, fromSettings) => {
    const own = { id: "own", secret: "secret" };
    const realFetch = fetch;
    vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        return google(request, await request.clone().text());
    });
    const store = new Store(
        join(mkdtempSync(join(tmpdir(), "kuma-")), "kuma.db"),
        cipher,
    );
    if (fromSettings) store.setSecret(GOOGLE_CLIENT, JSON.stringify(own));
    let asked: URL | undefined;
    const mcp = new McpConnectors(
        store,
        () => undefined,
        async (url) => {
            asked = new URL(url);
            const back = new URL(MCP_REDIRECT_URL);
            back.searchParams.set("code", "code");
            back.searchParams.set("state", asked.searchParams.get("state")!);
            await realFetch(back);
        },
    );
    expect(mcp.hasGoogleClient()).toBe(fromSettings);
    const status = () => mcp.list()[0]?.info.status;

    const id = mcp.add({
        name: drive.name,
        config: { transport: "http", url: drive.url },
        client: fromSettings ? undefined : own,
    });
    await vi.waitFor(() => expect(status()).toBe("ready"));
    expect(asked?.searchParams.get("client_id")).toBe(own.id);
    expect(asked?.searchParams.get("access_type")).toBe("offline");
    expect(asked?.searchParams.get("scope")).toBe(
        "https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file openid email",
    );
    expect(store.secret(`${id}:tokens`)).toContain("refresh");
    expect(mcp.list()[0]?.info).toMatchObject({
        provider: "google-drive",
        account: "ann@example.com",
    });
    await mcp.closeAll();

    // Without its sign-in, Kuma says so instead of looking connected.
    store.setSecret(`${id}:tokens`, null);
    mcp.connectAll();
    await vi.waitFor(() => expect(status()).toBe("sign-in"));
});

it("puts a tool with what reads or what writes", () => {
    const access = (name: string, readOnlyHint?: boolean) =>
        accessOf(
            {
                name,
                annotations:
                    readOnlyHint === undefined ? undefined : { readOnlyHint },
            },
            "Notion",
        );
    expect(access("notion-search")).toBe("read");
    expect(access("get_users")).toBe("read");
    expect(access("notion-update-page")).toBe("write");
    expect(access("getaway")).toBe("write");
    // What the server says wins over the name.
    expect(access("notion-fetch", false)).toBe("write");
    expect(access("notion-ping", true)).toBe("read");
});

it("reads whose account it is in what a server says", () => {
    expect(accountIn('{"id":1,"email":"ann@example.com"}')).toBe(
        "ann@example.com",
    );
    expect(accountIn("Signed in as ann.b@mail.example.com.")).toBe(
        "ann.b@mail.example.com",
    );
    expect(accountIn('{"displayName": "Ann B"}')).toBe("Ann B");
    expect(accountIn("Nobody")).toBeNull();
});

it("keeps the tools of two accounts apart, however long their names", () => {
    expect(toolPrefix("Grafana Pro")).toBe("grafana_pro");
    expect(toolPrefix("Google Calendar Personal")).not.toBe(
        toolPrefix("Google Calendar Perso"),
    );
    expect(toolPrefix("Google Calendar Personal").length).toBe(20);
});
