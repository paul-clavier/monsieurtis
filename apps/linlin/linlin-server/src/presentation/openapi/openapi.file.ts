import { AppModule } from "@/app.module";
import { configureApp } from "@/app.setup";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { createOpenApiDocument } from "./openapi.document";

/** The spec file. Nothing is started: no database or bucket is needed. */
export const renderOpenApiFile = async (): Promise<string> => {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        preview: true,
        logger: ["error"],
    });
    configureApp(app);
    return `${JSON.stringify(createOpenApiDocument(app), null, 4)}\n`;
};
