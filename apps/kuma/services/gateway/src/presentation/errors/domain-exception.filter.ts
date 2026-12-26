import {
    ReleaseNotFoundError,
    StorageNotSetUpError as ReleaseStorageNotSetUpError,
    SignInRefusedError,
} from "@/domain/release/release.error";
import {
    InvalidScheduleError,
    ServerNotConfirmedError,
} from "@/domain/routine/routine.error";
import {
    ContentSizeError,
    KeyProofExistsError,
    SessionCopyDeletedError,
    SessionCopyNotFoundError,
    StorageFullError,
    StorageNotSetUpError,
    WrongOffsetError,
} from "@/domain/session-copy/session-copy.error";
import { WebhookNotFoundError } from "@/domain/webhook/webhook.error";
import { DomainError } from "@/utils/errors";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import { Catch, HttpStatus } from "@nestjs/common";
import type { Response } from "express";

const statusOf = (error: DomainError): HttpStatus => {
    if (
        error instanceof WebhookNotFoundError ||
        error instanceof ReleaseNotFoundError ||
        error instanceof SessionCopyNotFoundError
    )
        return HttpStatus.NOT_FOUND;
    if (
        error instanceof WrongOffsetError ||
        error instanceof KeyProofExistsError
    )
        return HttpStatus.CONFLICT;
    if (error instanceof SessionCopyDeletedError) return HttpStatus.GONE;
    if (error instanceof ContentSizeError) return HttpStatus.PAYLOAD_TOO_LARGE;
    if (error instanceof StorageFullError)
        return HttpStatus.INSUFFICIENT_STORAGE;
    if (error instanceof SignInRefusedError) return HttpStatus.UNAUTHORIZED;
    if (
        error instanceof StorageNotSetUpError ||
        error instanceof ReleaseStorageNotSetUpError
    )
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
