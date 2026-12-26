import type { ApiRequest, Tool } from "./tool.entity";
import { InvalidToolArgumentsError } from "./tool.error";

const text = (name: string, value: unknown): string => {
    if (["string", "number", "boolean"].includes(typeof value)) {
        return String(value as string | number | boolean);
    }
    throw new InvalidToolArgumentsError(`${name} must be a single value`);
};

/** One segment of a path: it can't lead anywhere else. */
const segment = (name: string, value: unknown): string => {
    const raw = text(name, value);
    if (raw === "" || raw === "." || raw === "..") {
        throw new InvalidToolArgumentsError(`${name} isn't valid`);
    }
    return encodeURIComponent(raw);
};

/**
 * The API call behind a tool call. Only what makes the call impossible is
 * checked: the app checks the rest, and says what is wrong.
 */
export const buildRequest = (
    { inputSchema, operation }: Pick<Tool, "inputSchema" | "operation">,
    args: Record<string, unknown>,
): ApiRequest => {
    const known = Object.keys(inputSchema.properties ?? {});
    // An argument that did nothing would mislead the model.
    const unknown = Object.keys(args).filter((name) => !known.includes(name));
    if (unknown.length > 0) {
        throw new InvalidToolArgumentsError(
            `No argument is called ${unknown.join(", ")}. There is: ${known.join(", ") || "none"}`,
        );
    }
    const missing = (inputSchema.required ?? []).filter(
        (name) => args[name] === undefined,
    );
    if (missing.length > 0) {
        throw new InvalidToolArgumentsError(`Missing: ${missing.join(", ")}`);
    }

    let path = operation.path;
    for (const [name, param] of Object.entries(operation.pathParams)) {
        // A function: `$&` in a value would mean something.
        path = path.replace(`{${param}}`, () => segment(name, args[name]));
    }
    const query = new URLSearchParams();
    for (const [name, param] of Object.entries(operation.queryParams)) {
        const value = args[name];
        if (value === undefined || value === null) continue;
        query.set(
            param,
            Array.isArray(value)
                ? value.map((item) => text(name, item)).join(",")
                : text(name, value),
        );
    }

    const { body } = operation;
    return {
        method: operation.method,
        path: query.size > 0 ? `${path}?${query.toString()}` : path,
        ...(body && {
            body:
                "argument" in body
                    ? args[body.argument]
                    : Object.fromEntries(
                          body.fields
                              .filter((field) => args[field] !== undefined)
                              .map((field) => [field, args[field]]),
                      ),
        }),
    };
};
