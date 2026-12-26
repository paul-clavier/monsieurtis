import { expect, it } from "vitest";
import {
    CONNECTOR_PROVIDERS,
    grafanaStack,
    grafanaUrl,
    providerOfUrl,
    searchProviders,
} from "./connector-providers";

it("tells who each server's address is of", () => {
    const servers = CONNECTOR_PROVIDERS.flatMap(({ id, setup }) =>
        setup.by === "mcp" ? [[id, setup.url]] : [],
    );
    expect(servers.map(([, url]) => providerOfUrl(url!)?.id)).toEqual(
        servers.map(([id]) => id),
    );
    expect(providerOfUrl("https://mcp.example.com/mcp")).toBeUndefined();
    const ids = CONNECTOR_PROVIDERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
});

it("makes a Grafana's address from what the user has", () => {
    const url = "https://mcp.grafana.com/mcp/my-team.grafana.net";
    for (const text of [
        "my-team",
        "my-team.grafana.net",
        " https://My-Team.grafana.net/dashboards ",
    ])
        expect(grafanaUrl(text)).toBe(url);
    expect(grafanaUrl("grafana.example.com")).toBeNull();
    expect(grafanaUrl("")).toBeNull();
    expect(grafanaStack(url)).toBe("my-team.grafana.net");
    expect(providerOfUrl(url)?.id).toBe("grafana");
});

it("finds providers by what they are for", () => {
    expect(searchProviders("cal")[0]?.name).toBe("Calendly");
    expect(searchProviders("google mail").map((p) => p.id)).toEqual(["gmail"]);
    expect(searchProviders("nothing like it")).toEqual([]);
});
