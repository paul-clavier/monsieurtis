import {
    InvalidScheduleError,
    ServerNotConfirmedError,
    ServerNotLinkedError,
} from "@/domain/routine/routine.error";
import { WebhookNotFoundError } from "@/domain/webhook/webhook.error";
import { DomainError } from "@/utils/errors";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { Catch, HttpStatus } from "@nestjs/common";
import type { Response } from "express";

const statusOf = (error: DomainError): HttpStatus => {
    if (error instanceof WebhookNotFoundError) return HttpStatus.NOT_FOUND;
    if (
        error instanceof ServerNotConfirmedError ||
        error instanceof ServerNotLinkedError
    )
        return HttpStatus.FORBIDDEN;
    if (error instanceof InvalidScheduleError)
        return HttpStatus.UNPROCESSABLE_ENTITY;
    return HttpStatus.BAD_GATEWAY;
};

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter<DomainError> {
    catch(error: DomainError, host: ArgumentsHost) {
        host.switchToHttp()
            .getResponse<Response>()
            .status(statusOf(error))
            .json({ code: error.code, message: error.message });
    }
}
