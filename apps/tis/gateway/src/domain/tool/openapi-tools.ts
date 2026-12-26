import type {
    App,
    JsonSchema,
    OpenApiOperation,
    OpenApiSpec,
} from "../app/app.entity";
import type { Tool, ToolOperation } from "./tool.entity";

const SCHEMAS = "#/components/schemas/";
const JSON_TYPE = "application/json";

/** Every `$ref` of a schema, renamed to where a tool keeps its definitions. */
const localizeRefs = <T>(value: T, found: Set<string>): T => {
    if (Array.isArray(value)) {
        return value.map((item: unknown) => localizeRefs(item, found)) as T;
    }
    if (typeof value !== "object" || value === null) return value;
    return Object.fromEntries(
        Object.entries(value).map(([key, item]: [string, unknown]) => {
            if (
                key === "$ref" &&
                typeof item === "string" &&
                item.startsWith(SCHEMAS)
            ) {
                const name = item.slice(SCHEMAS.length);
                found.add(name);
                return [key, `#/$defs/${name}`];
            }
            return [key, localizeRefs(item, found)];
        }),
    ) as T;
};

/** The schemas that `names` lead to, directly or not. */
const collectDefs = (
    names: Set<string>,
    schemas: Record<string, JsonSchema>,
): Record<string, JsonSchema> => {
    const defs: Record<string, JsonSchema> = {};
    const left = [...names];
    for (let name = left.pop(); name !== undefined; name = left.pop()) {
        const schema = schemas[name];
        if (name in defs || !schema) continue;
        const next = new Set<string>();
        defs[name] = localizeRefs(schema, next);
        left.push(...next);
    }
    return defs;
};

/** Models only take these characters: `filters[search]` → `filters_search`. */
const argumentName = (name: string): string =>
    name.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");

const buildTool = (
    app: App,
    method: string,
    path: string,
    operation: OpenApiOperation,
    schemas: Record<string, JsonSchema>,
): Tool | null => {
    // Also when it can be read signed out: another requirement is then empty.
    const scope = operation.security?.flatMap((requirement) =>
        Object.values(requirement).flat(),
    )[0];
    const bodies = operation.requestBody?.content;
    const answers = Object.entries(operation.responses ?? {})
        .filter(([status]) => status.startsWith("2"))
        .flatMap(([, { content }]) => Object.keys(content ?? {}));
    if (
        !operation.operationId ||
        operation["x-mcp"] === false ||
        // Without one, who could call it isn't known.
        !scope ||
        // Files don't go through a model.
        (bodies && !bodies[JSON_TYPE]) ||
        answers.some((type) => type !== JSON_TYPE)
    ) {
        return null;
    }

    const properties: Record<string, JsonSchema> = {};
    const required: string[] = [];
    const call: ToolOperation = {
        method: method.toUpperCase(),
        path,
        pathParams: {},
        queryParams: {},
        body: null,
    };
    for (const param of operation.parameters ?? []) {
        if (param.in !== "path" && param.in !== "query") continue;
        const name = argumentName(param["x-fern-parameter-name"] ?? param.name);
        properties[name] = {
            ...param.schema,
            ...(param.description && { description: param.description }),
        };
        if (param.required) required.push(name);
        (param.in === "path" ? call.pathParams : call.queryParams)[name] =
            param.name;
    }

    const declared = bodies?.[JSON_TYPE]?.schema;
    if (declared) {
        const body = declared.$ref
            ? schemas[declared.$ref.slice(SCHEMAS.length)]
            : declared;
        const fields = Object.keys(body?.properties ?? {});
        const flat =
            body?.type === "object" &&
            fields.length > 0 &&
            fields.every(
                (field) =>
                    !(field in properties) && argumentName(field) === field,
            );
        if (flat) {
            Object.assign(properties, body.properties);
            required.push(...(body.required ?? []));
            call.body = { fields };
        } else {
            properties.body = declared;
            if (operation.requestBody?.required) required.push("body");
            call.body = { argument: "body" };
        }
    }

    const refs = new Set<string>();
    const localized = localizeRefs(properties, refs);
    const defs = collectDefs(refs, schemas);
    return {
        name: `${app.id}_${operation.operationId}`,
        app,
        title: operation.summary ?? operation.operationId,
        description: [operation.summary, operation.description]
            .filter(Boolean)
            .join(". "),
        inputSchema: {
            type: "object",
            properties: localized,
            ...(required.length > 0 && { required }),
            additionalProperties: false,
            ...(Object.keys(defs).length > 0 && { $defs: defs }),
        },
        readOnly: scope.endsWith(":read"),
        scope,
        operation: call,
    };
};

/**
 * One tool per operation that a model can use. An operation is left out if the
 * app says so (`x-mcp: false`), or if it sends or returns a file.
 */
export const buildTools = (app: App, spec: OpenApiSpec): Tool[] =>
    Object.entries(spec.paths).flatMap(([path, item]) =>
        Object.entries(item).flatMap(
            ([method, operation]) =>
                buildTool(
                    app,
                    method,
                    path,
                    operation,
                    spec.components?.schemas ?? {},
                ) ?? [],
        ),
    );
