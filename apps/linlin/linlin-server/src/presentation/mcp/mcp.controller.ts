import { OIDC_MCP_CLIENT_ID } from "@/app.constants";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
    AcceptClients,
    RequireAuth,
    type AuthenticatedRequest,
} from "@monsieurtis/ory-nest";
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
import { PROTECTED_RESOURCE_METADATA } from "./mcp.metadata";
import { McpToolsFactory } from "./mcp.tools";

/**
 * Linlin as a remote MCP server (Streamable HTTP, stateless). Only tokens
 * from the `linlin-mcp` Hydra client are accepted here, and only here.
 */
@Controller("mcp")
@AcceptClients(OIDC_MCP_CLIENT_ID)
@UseFilters(McpUnauthorizedFilter)
export class McpController {
    constructor(private readonly tools: McpToolsFactory) {}

    @Post("/")
    @RequireAuth()
    async handle(
        @Req() req: Request & AuthenticatedRequest,
        @Res() res: Response,
    ) {
        // `@RequireAuth()` guarantees a user.
        const server = this.tools.create({ userId: req.user!.sub });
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

    // Stateless: no server-sent stream to open, no session to end.
    @Get("/")
    @Delete("/")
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
}

/** OAuth protected-resource metadata, served at the host root. */
@Controller(".well-known")
export class McpMetadataController {
    @Get(["oauth-protected-resource", "oauth-protected-resource/api/mcp"])
    metadata() {
        return PROTECTED_RESOURCE_METADATA;
    }
}
