import {
    S3_ACCESS_KEY_ID,
    S3_ENDPOINT,
    S3_FORCE_PATH_STYLE,
    S3_RAW_PREFIX,
    S3_REGION,
    S3_SECRET_ACCESS_KEY,
} from "@/app.constants";
import type { RawStorage } from "@/domain/source/raw-storage.client";
import {
    GetObjectCommand,
    NoSuchKey,
    PutObjectCommand,
    S3Client,
} from "@aws-sdk/client-s3";
import { gunzipSync, gzipSync } from "node:zlib";

export class S3RawStorage implements RawStorage {
    private readonly client = new S3Client({
        endpoint: S3_ENDPOINT,
        region: S3_REGION,
        forcePathStyle: S3_FORCE_PATH_STYLE,
        credentials: {
            accessKeyId: S3_ACCESS_KEY_ID,
            secretAccessKey: S3_SECRET_ACCESS_KEY,
        },
    });

    constructor(private readonly bucket: string) {}

    async put(key: string, content: string): Promise<void> {
        await this.client.send(
            new PutObjectCommand({
                Bucket: this.bucket,
                Key: this.keyOf(key),
                Body: gzipSync(content),
                ContentType: "application/gzip",
            }),
        );
    }

    async get(key: string): Promise<string | null> {
        try {
            const { Body } = await this.client.send(
                new GetObjectCommand({
                    Bucket: this.bucket,
                    Key: this.keyOf(key),
                }),
            );
            if (!Body) return null;
            return gunzipSync(await Body.transformToByteArray()).toString();
        } catch (error) {
            if (error instanceof NoSuchKey) return null;
            throw error;
        }
    }

    private keyOf = (key: string) => `${S3_RAW_PREFIX}${key}.gz`;
}
