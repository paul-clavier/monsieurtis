import { DomainError, ObjectNotFoundError } from "@/utils/errors";
import {
    type ArgumentsHost,
    Catch,
    type ExceptionFilter,
    HttpStatus,
} from "@nestjs/common";
import type { Response } from "express";

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter<DomainError> {
    catch(error: DomainError, host: ArgumentsHost) {
        const status =
            error instanceof ObjectNotFoundError
                ? HttpStatus.NOT_FOUND
                : HttpStatus.UNPROCESSABLE_ENTITY;
        host.switchToHttp()
            .getResponse<Response>()
            .status(status)
            .json({ statusCode: status, message: error.message });
    }
}
