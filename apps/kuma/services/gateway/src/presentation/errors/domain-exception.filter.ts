import {
    ReleaseNotFoundError,
    SignInRefusedError,
    StorageNotSetUpError,
} from "@/domain/release/release.error";
import {
    InvalidScheduleError,
    ServerNotConfirmedError,
} from "@/domain/routine/routine.error";
import { WebhookNotFoundError } from "@/domain/webhook/webhook.error";
import { DomainError } from "@/utils/errors";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { Catch, HttpStatus } from "@nestjs/common";
import type { Response } from "express";

const statusOf = (error: DomainError): HttpStatus => {
    if (
        error instanceof WebhookNotFoundError ||
        error instanceof ReleaseNotFoundError
    )
        return HttpStatus.NOT_FOUND;
    if (error instanceof SignInRefusedError) return HttpStatus.UNAUTHORIZED;
    if (error instanceof StorageNotSetUpError)
        return HttpStatus.SERVICE_UNAVAILABLE;
    if (error instanceof ServerNotConfirmedError) return HttpStatus.FORBIDDEN;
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
