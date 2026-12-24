import { WebhookNotFoundError } from "@/domain/webhook/webhook.error";
import { DomainError } from "@/utils/errors";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { Catch, HttpStatus } from "@nestjs/common";
import type { Response } from "express";

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter<DomainError> {
    catch(error: DomainError, host: ArgumentsHost) {
        const status =
            error instanceof WebhookNotFoundError
                ? HttpStatus.NOT_FOUND
                : HttpStatus.BAD_GATEWAY;
        host.switchToHttp()
            .getResponse<Response>()
            .status(status)
            .json({ code: error.code, message: error.message });
    }
}
