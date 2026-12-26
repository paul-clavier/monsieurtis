/** An app behind the gateway. */
export interface App {
    /** Its id everywhere: folder, OAuth scopes, prefix of its tools. */
    id: string;
    /** Its public address. The spec of its API is at `/api/openapi.json`. */
    url: string;
}

/** The parts of an OpenAPI 3.1 spec that the tools are made from. */
export interface OpenApiSpec {
    info: { title: string };
    paths: Record<string, Record<string, OpenApiOperation>>;
    components?: { schemas?: Record<string, JsonSchema> };
    /** How to use the app's tools together. */
    "x-mcp-instructions"?: string;
}

export interface OpenApiOperation {
    operationId?: string;
    summary?: string;
    description?: string;
    security?: Record<string, string[]>[];
    parameters?: OpenApiParameter[];
    requestBody?: {
        required?: boolean;
        content: Record<string, { schema: JsonSchema }>;
    };
    responses?: Record<string, { content?: Record<string, unknown> }>;
    /** `false`: not for a model. */
    "x-mcp"?: boolean;
}

export interface OpenApiParameter {
    name: string;
    in: "path" | "query" | "header" | "cookie";
    required?: boolean;
    description?: string;
    schema: JsonSchema;
    /** A friendlier name than `filters[search]`. */
    "x-fern-parameter-name"?: string;
}

export type JsonSchema = Record<string, unknown> & {
    $ref?: string;
    type?: string | string[];
    properties?: Record<string, JsonSchema>;
    required?: string[];
};
