import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ZodValidationPipe } from "nestjs-zod";
import type { IncomingMessage } from "node:http";
import { AppModule } from "./app.module";

/** What Kuma's server takes. */
const MAX_BODY = 256 * 1024;

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        bodyParser: false,
    });
    const isWebhook = ({ url }: IncomingMessage) =>
        url?.startsWith("/webhooks/") ?? false;
    // Handed over as it came, whatever it is.
    app.useBodyParser("raw", { type: isWebhook, limit: MAX_BODY });
    app.useBodyParser("json", { limit: MAX_BODY });
    app.useGlobalPipes(new ZodValidationPipe());
    app.enableShutdownHooks();
    await app.listen(process.env.PORT ?? 8000);
}
bootstrap().catch((err) => {
    console.error(err);
    process.exit(1);
});
