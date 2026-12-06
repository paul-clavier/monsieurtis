import { IMAGE_DOWNLOAD_CLIENT } from "@/domain/injection-tokens";
import type { ImageDownloadClient } from "@/domain/setup-photo/image-download.client";
import { Provider } from "@nestjs/common";
import { WebImageDownloadClient } from "./web-image.client";

export const ImageDownloadClientProvider: Provider<ImageDownloadClient> = {
    provide: IMAGE_DOWNLOAD_CLIENT,
    useClass: WebImageDownloadClient,
};
