import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    UnauthorizedException,
} from "@nestjs/common";
import type { Response } from "express";
import { WWW_AUTHENTICATE } from "./mcp.metadata";

/**
 * A 401 from the MCP endpoint (no token, or one the global guard rejected)
 * tells the client where to sign in, so it can run OAuth and retry.
 */
@Catch(UnauthorizedException)
export class McpUnauthorizedFilter implements ExceptionFilter<UnauthorizedException> {
    catch(error: UnauthorizedException, host: ArgumentsHost) {
        host.switchToHttp()
            .getResponse<Response>()
            .status(401)
            .set("WWW-Authenticate", WWW_AUTHENTICATE)
            .json({ statusCode: 401, message: error.message });
    }
}
