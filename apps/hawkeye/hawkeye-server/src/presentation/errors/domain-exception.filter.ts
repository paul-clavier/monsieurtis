import {
    DomainError,
    ForbiddenError,
    LimitError,
    ObjectNotFoundError,
    UnavailableError,
} from "@/utils/errors";
import {
    type ArgumentsHost,
    Catch,
    type ExceptionFilter,
    HttpStatus,
} from "@nestjs/common";
import type { Response } from "express";

const STATUSES = [
    [ObjectNotFoundError, HttpStatus.NOT_FOUND],
    [LimitError, HttpStatus.TOO_MANY_REQUESTS],
    [ForbiddenError, HttpStatus.FORBIDDEN],
    [UnavailableError, HttpStatus.SERVICE_UNAVAILABLE],
] as const;

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter<DomainError> {
    catch(error: DomainError, host: ArgumentsHost) {
        const status =
            STATUSES.find(([type]) => error instanceof type)?.[1] ??
            HttpStatus.UNPROCESSABLE_ENTITY;
        host.switchToHttp()
            .getResponse<Response>()
            .status(status)
            .json({ statusCode: status, message: error.message });
    }
}
