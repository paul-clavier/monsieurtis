import { applyDecorators, HttpStatus } from "@nestjs/common";
import {
    ApiBody,
    ApiConsumes,
    ApiExtension,
    ApiOperation,
    ApiParam,
    ApiProduces,
    ApiQuery,
    ApiResponse,
} from "@nestjs/swagger";
import type { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import {
    schemaRef,
    type RequestName,
    type ResponseName,
} from "./openapi.schemas";

export type OperationGroup =
    | "setups"
    | "photos"
    | "ingredients"
    | "tags"
    | "cook-ups";

interface QueryParam {
    /** As the API reads it, e.g. `filters[search]`. */
    name: string;
    /** What to call it in the CLI and the MCP, when `name` won't do. */
    alias?: string;
    description: string;
    schema: SchemaObject;
}

type ErrorStatus = 403 | 404 | 409 | 422;
const ERRORS: Record<ErrorStatus, string> = {
    403: "It isn't yours to change.",
    404: "It doesn't exist, or you can't see it.",
    409: "It clashes with something that exists.",
    422: "Understood, but not possible: `code` says why.",
};

export interface OperationOptions {
    group: OperationGroup;
    /** Name in its group: `setups list`, `setups_list`. */
    name: string;
    summary: string;
    description?: string;
    /** What each path parameter is. */
    params?: Record<string, { description: string; schema?: SchemaObject }>;
    query?: QueryParam[];
    body?: RequestName | { file: string; description: string };
    response:
        | { schema: ResponseName; status?: HttpStatus; description?: string }
        | { list: ResponseName; description?: string }
        | { listOrPage: ResponseName; page: ResponseName; description?: string }
        | { binary: string; description?: string };
    errors?: ErrorStatus[];
    /** `false`: no tool for it in the MCP. For what a model shouldn't do. */
    mcp?: false;
}

const json = (schema: object) => ({ "application/json": { schema } });

const responseOf = (response: OperationOptions["response"]) => {
    if ("binary" in response) {
        return {
            content: {
                [response.binary]: {
                    schema: { type: "string", format: "binary" },
                },
            },
        };
    }
    if ("list" in response) {
        return {
            content: json({ type: "array", items: schemaRef(response.list) }),
        };
    }
    if ("listOrPage" in response) {
        return {
            content: json({
                oneOf: [
                    { type: "array", items: schemaRef(response.listOrPage) },
                    schemaRef(response.page),
                ],
            }),
        };
    }
    return { content: json(schemaRef(response.schema)) };
};

/**
 * Publishes a route: it gets in the OpenAPI spec, so in the docs, the CLI and
 * the MCP.
 * Who can call it is read from `@Permission()` and `@RequireAuth()`, not said
 * again.
 */
export const Operation = ({
    group,
    name,
    summary,
    description,
    params = {},
    query = [],
    body,
    response,
    errors = [],
    mcp,
}: OperationOptions): MethodDecorator => {
    const status =
        "schema" in response
            ? (response.status ?? HttpStatus.OK)
            : HttpStatus.OK;
    const isFile = typeof body === "object";
    return applyDecorators(
        ApiOperation({
            operationId: `${group.replaceAll("-", "_")}_${name}`,
            tags: [group],
            summary,
            description,
        }),
        ApiExtension("x-fern-sdk-group-name", group),
        ApiExtension("x-fern-sdk-method-name", name),
        ...(mcp === false ? [ApiExtension("x-mcp", false)] : []),
        ...Object.entries(params).map(([param, options]) =>
            ApiParam({
                name: param,
                description: options.description,
                schema: options.schema ?? { type: "string", format: "uuid" },
            }),
        ),
        ...query.map(({ alias, ...param }) =>
            ApiQuery({
                ...param,
                required: false,
                // Lists are comma-separated.
                ...(param.schema.type === "array" && {
                    style: "form",
                    explode: false,
                }),
                ...(alias && { "x-fern-parameter-name": alias }),
            }),
        ),
        ...(isFile
            ? [
                  ApiConsumes("multipart/form-data"),
                  ApiBody({
                      required: true,
                      schema: {
                          type: "object",
                          required: [body.file],
                          properties: {
                              [body.file]: {
                                  type: "string",
                                  format: "binary",
                                  description: body.description,
                              },
                          },
                      },
                  }),
              ]
            : body
              ? [ApiBody({ required: true, schema: schemaRef(body) })]
              : []),
        ...("binary" in response ? [ApiProduces(response.binary)] : []),
        ApiResponse({
            status,
            description: response.description ?? "Done.",
            ...responseOf(response),
        }),
        ...errors.map((error) =>
            ApiResponse({
                status: error,
                description: ERRORS[error],
                content: json(schemaRef("Error")),
            }),
        ),
    ) as MethodDecorator;
};

/** `?include=`: the relations to load. */
export const includeParam = (relations: readonly string[]): QueryParam => ({
    name: "include",
    description: "What to return along with it.",
    schema: { type: "array", items: { type: "string", enum: [...relations] } },
});

/** `?sort=`, `?pagination[page]=` and `?pagination[pageSize]=` of a list. */
export const listParams = (sortFields: readonly string[]): QueryParam[] => [
    {
        name: "sort",
        description: "Order of the results.",
        schema: {
            type: "string",
            enum: sortFields.flatMap((field) => [
                `${field}:ASC`,
                `${field}:DESC`,
            ]),
        },
    },
    {
        name: "pagination[page]",
        alias: "page",
        description:
            "Page to return, from 1. Goes with the page size: without both, everything is returned.",
        schema: { type: "integer", minimum: 1 },
    },
    {
        name: "pagination[pageSize]",
        alias: "pageSize",
        description: "Results per page.",
        schema: { type: "integer", minimum: 1, maximum: 500 },
    },
];
