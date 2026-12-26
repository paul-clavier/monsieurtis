import type { App, JsonSchema } from "../app/app.entity";

/** An operation of an app, as a model calls it. */
export interface Tool {
    /** `<app>_<operation>`: `linlin_setups_list`. */
    name: string;
    app: App;
    title: string;
    description: string;
    inputSchema: JsonSchema & { type: "object" };
    /** Changes nothing. */
    readOnly: boolean;
    /** What the token must allow, e.g. `linlin:read`. */
    scope: string;
    operation: ToolOperation;
}

/** Where each argument goes in the call. */
export interface ToolOperation {
    method: string;
    /** `/api/setups/{id}` */
    path: string;
    /** Argument → parameter of the path. */
    pathParams: Record<string, string>;
    /** Argument → parameter of the query: `search` → `filters[search]`. */
    queryParams: Record<string, string>;
    /** Arguments that are fields of the body, or the one that is all of it. */
    body: { fields: string[] } | { argument: string } | null;
}

export interface ApiRequest {
    method: string;
    /** From the root of the app, with its query. */
    path: string;
    body?: unknown;
}

/** Who is calling, from their access token. */
export interface Caller {
    accessToken: string;
    scopes: readonly string[];
    /** The apps they have access to. */
    apps: ReadonlySet<string>;
}
