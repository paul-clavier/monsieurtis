import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { PORT } from "./app.constants";
import { AppModule } from "./app.module";

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);
    // A whole recipe fits.
    app.useBodyParser("json", { limit: "1mb" });
    await app.listen(PORT);
}
bootstrap().catch((error) => {
    console.error(error);
    process.exit(1);
});
