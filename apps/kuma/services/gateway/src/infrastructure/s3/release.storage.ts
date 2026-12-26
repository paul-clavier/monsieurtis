import { S3 } from "@/app.constants";
import type { Arch, Release } from "@/domain/release/release.entity";
import { imageName, isVersion } from "@/domain/release/release.entity";
import { StorageNotSetUpError } from "@/domain/release/release.error";
import type { ReleaseStorage } from "@/domain/release/release.storage";
import { GetObjectCommand, NoSuchKey, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { OnModuleDestroy } from "@nestjs/common";
import { Injectable } from "@nestjs/common";

const LINK_SECONDS = 5 * 60;

/*
 * Written by .github/workflows/kuma-release.yml:
 *
 * releases/latest.json
 * releases/<version>/Kuma-<arch>.dmg
 */
const LATEST = "releases/latest.json";

@Injectable()
export class S3ReleaseStorage implements ReleaseStorage, OnModuleDestroy {
    private readonly client = S3
        ? new S3Client({
              endpoint: S3.endpoint,
              region: S3.region,
              forcePathStyle: S3.forcePathStyle,
              credentials: S3.credentials,
              // Not every storage knows the newer ones.
              requestChecksumCalculation: "WHEN_REQUIRED",
              responseChecksumValidation: "WHEN_REQUIRED",
          })
        : null;

    onModuleDestroy() {
        this.client?.destroy();
    }

    async findLatest(): Promise<Release | null> {
        const { client, bucket } = this.ready();
        try {
            const { Body } = await client.send(
                new GetObjectCommand({ Bucket: bucket, Key: LATEST }),
            );
            const { version, sha256 } = JSON.parse(
                (await Body?.transformToString()) ?? "{}",
            ) as Partial<Release>;
            return isVersion(version) && sha256 ? { version, sha256 } : null;
        } catch (error) {
            if (error instanceof NoSuchKey) return null;
            throw error;
        }
    }

    createLink(version: string, arch: Arch): Promise<string> {
        const { client, bucket } = this.ready();
        const name = imageName(arch);
        return getSignedUrl(
            client,
            new GetObjectCommand({
                Bucket: bucket,
                Key: `releases/${version}/${name}`,
                ResponseContentDisposition: `attachment; filename="${name}"`,
            }),
            { expiresIn: LINK_SECONDS },
        );
    }

    private ready() {
        if (!this.client || !S3) throw new StorageNotSetUpError();
        return { client: this.client, bucket: S3.bucket };
    }
}
