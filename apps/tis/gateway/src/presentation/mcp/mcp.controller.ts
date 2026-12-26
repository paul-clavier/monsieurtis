import type { Caller } from "@/domain/tool/tool.entity";
import { CallToolUseCase } from "@/domain/use-cases/mutate/call-tool.use-case";
import { FetchToolsUseCase } from "@/domain/use-cases/query/fetch-tools.use-case";
import { DomainError } from "@/utils/errors";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { RequireAuth, type AuthenticatedRequest } from "@monsieurtis/ory-nest";
import {
    Controller,
    Delete,
    Get,
    HttpCode,
    Post,
    Req,
    Res,
    UseFilters,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { McpUnauthorizedFilter } from "./mcp-unauthorized.filter";
import { mapAnswerToMcp, mapErrorToMcp, mapToolToMcp } from "./mcp.mapper";
import { PROTECTED_RESOURCE_METADATA } from "./mcp.metadata";

const callerOf = ({ user, headers }: AuthenticatedRequest): Caller => ({
    // `@RequireAuth()` guarantees both.
    accessToken: headers.authorization!.replace(/^Bearer\s+/i, ""),
    scopes: user!.scopes,
    apps: new Set(user!.apps.keys()),
});

/**
 * One MCP endpoint for all the apps (Streamable HTTP). Stateless: a server per
 * request, and nothing kept, so any instance can answer.
 */
@Controller("mcp")
@UseFilters(McpUnauthorizedFilter)
export class McpController {
    constructor(
        private readonly fetchTools: FetchToolsUseCase,
        private readonly callTool: CallToolUseCase,
    ) {}

    @Post()
    @RequireAuth()
    async handle(
        @Req() req: Request & AuthenticatedRequest,
        @Res() res: Response,
    ) {
        const server = await this.createServer(callerOf(req));
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        });
        res.on("close", () => {
            void transport.close();
            void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    }

    // Stateless: no stream to open, no session to end.
    @Get()
    @Delete()
    @HttpCode(405)
    notAllowed(@Res() res: Response) {
        res.status(405)
            .set("Allow", "POST")
            .json({
                jsonrpc: "2.0",
                error: { code: -32000, message: "Method not allowed" },
                id: null,
            });
    }

    private async createServer(caller: Caller): Promise<Server> {
        const { tools, instructions } = await this.fetchTools.execute({
            caller,
        });
        const server = new Server(
            { name: "monsieurtis", version: "1.0.0" },
            {
                capabilities: { tools: {} },
                instructions:
                    instructions.join("\n\n") ||
                    "This account has access to no app here, or the apps don't answer.",
            },
        );
        server.setRequestHandler(ListToolsRequestSchema, () => ({
            tools: tools.map(mapToolToMcp),
        }));
        server.setRequestHandler(
            CallToolRequestSchema,
            async ({ params: { name, arguments: args = {} } }) => {
                try {
                    return mapAnswerToMcp(
                        await this.callTool.execute({ caller, name, args }),
                    );
                } catch (error) {
                    if (error instanceof DomainError) {
                        return mapErrorToMcp(error);
                    }
                    throw error;
                }
            },
        );
        return server;
    }
}

@Controller(".well-known/oauth-protected-resource")
export class McpMetadataController {
    @Get(["/", "/mcp"])
    get() {
        return PROTECTED_RESOURCE_METADATA;
    }
}
