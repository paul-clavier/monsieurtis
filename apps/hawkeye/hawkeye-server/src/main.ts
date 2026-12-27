import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ZodValidationPipe } from "nestjs-zod";
import "reflect-metadata";
import { PORT } from "./app.constants";
import { AppModule } from "./app.module";
import { PostgresService } from "./infrastructure/postgres/postgres.service";

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);
    // Only the pipeline writes.
    app.get(PostgresService, { strict: false }).isReadOnly = true;
    app.setGlobalPrefix("api", { exclude: ["sitemap.xml"] });
    app.useGlobalPipes(new ZodValidationPipe());
    app.enableShutdownHooks();
    await app.listen(PORT);
}
bootstrap().catch((error) => {
    console.error(error);
    process.exit(1);
});
