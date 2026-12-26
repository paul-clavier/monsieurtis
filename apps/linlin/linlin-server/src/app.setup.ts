import type { NestExpressApplication } from "@nestjs/platform-express";
import { ZodValidationPipe } from "nestjs-zod";

/** What the server and its OpenAPI spec have to agree on. */
export const configureApp = (app: NestExpressApplication) => {
    app.set("query parser", "extended");
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ZodValidationPipe());
};
