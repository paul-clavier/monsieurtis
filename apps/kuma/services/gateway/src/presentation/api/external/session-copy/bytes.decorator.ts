import { MAX_PART_SIZE } from "@/domain/session-copy/session-copy.entity";
import type { ExecutionContext } from "@nestjs/common";
import { BadRequestException, createParamDecorator } from "@nestjs/common";
import type { Request, Response } from "express";
import { raw } from "express";

const parse = raw({ type: "application/octet-stream", limit: MAX_PART_SIZE });

/** The body as it came. Read here, once the guard knows who sends it. */
export const Bytes = createParamDecorator(
    async (_: unknown, context: ExecutionContext): Promise<Uint8Array> => {
        const http = context.switchToHttp();
        const request = http.getRequest<Request>();
        await new Promise<void>((done, fail) =>
            parse(request, http.getResponse<Response>(), (error?: unknown) =>
                error ? fail(error as Error) : done(),
            ),
        );
        const body: unknown = request.body;
        if (!Buffer.isBuffer(body))
            throw new BadRequestException(
                "Send bytes, as application/octet-stream",
            );
        return body;
    },
);
