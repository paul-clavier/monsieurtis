export interface DownloadedImage {
    content: Uint8Array;
    contentType: string;
}

/** Downloads a photo from the public web. */
export interface ImageDownloadClient {
    /**
     * Throws `PhotoDownloadError` when `url` is not a public https image
     * of at most `maxBytes`.
     */
    download: (url: string, maxBytes: number) => Promise<DownloadedImage>;
}
