import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    UnauthorizedException,
} from "@nestjs/common";
import type { Response } from "express";
import { WWW_AUTHENTICATE } from "./mcp.metadata";

/** Tells the client where to sign in, so that it does and tries again. */
@Catch(UnauthorizedException)
export class McpUnauthorizedFilter implements ExceptionFilter<UnauthorizedException> {
    catch(error: UnauthorizedException, host: ArgumentsHost) {
        const statusCode = error.getStatus();
        host.switchToHttp()
            .getResponse<Response>()
            .status(statusCode)
            .set("WWW-Authenticate", WWW_AUTHENTICATE)
            .json({ statusCode, message: error.message });
    }
}
