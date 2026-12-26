import type { ApiAnswer } from "@/domain/app/app-api.client";
import type { Tool as DomainTool } from "@/domain/tool/tool.entity";
import type { DomainError } from "@/utils/errors";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";

/** Past this, it would fill the model's context for nothing. */
const MAX_CHARS = 100_000;

export const mapToolToMcp = (tool: DomainTool): Tool => ({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: {
        readOnlyHint: tool.readOnly,
        destructiveHint: !tool.readOnly && tool.operation.method !== "POST",
        openWorldHint: false,
    },
});

const failure = (value: object): CallToolResult => ({
    isError: true,
    content: [{ type: "text", text: JSON.stringify(value) }],
});

/** An error the model can read, and often fix by itself. */
export const mapErrorToMcp = ({ code, message }: DomainError): CallToolResult =>
    failure({ code, message });

export const mapAnswerToMcp = ({ status, body }: ApiAnswer): CallToolResult => {
    if (status >= 400) {
        return failure(
            typeof body === "object" && body !== null
                ? body
                : { message: `The app answered with an error (${status})` },
        );
    }
    const text = JSON.stringify(body ?? { done: true });
    return text.length > MAX_CHARS
        ? failure({
              code: "AnswerTooLong",
              message:
                  "There is too much to return. Ask for a page (page and pageSize), filter, or include less.",
          })
        : { content: [{ type: "text", text }] };
};
