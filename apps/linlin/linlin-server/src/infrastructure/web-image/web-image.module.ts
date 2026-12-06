import { Module } from "@nestjs/common";
import { ImageDownloadClientProvider } from "./web-image.provider";

@Module({
    providers: [ImageDownloadClientProvider],
    exports: [ImageDownloadClientProvider],
})
export class WebImageModule {}
