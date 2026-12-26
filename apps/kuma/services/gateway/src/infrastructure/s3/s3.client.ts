import { S3 } from "@/app.constants";
import type {
    SessionCopy,
    UserCopies,
} from "@/domain/session-copy/session-copy.entity";
import { StorageNotSetUpError } from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import type { _Object } from "@aws-sdk/client-s3";
import {
    DeleteObjectCommand,
    GetObjectCommand,
    NoSuchKey,
    paginateListObjectsV2,
    PutObjectCommand,
    S3Client,
    S3ServiceException,
} from "@aws-sdk/client-s3";
import type { OnModuleDestroy } from "@nestjs/common";
import { Injectable } from "@nestjs/common";

const DELETED_AT_ONCE = 20;

/*
 * users/<user>/key-proof
 * users/<user>/sessions/<session>/parts/<offset>
 * users/<user>/sessions/<session>/details
 * users/<user>/sessions/<session>/deleted
 */
const userFolder = (userId: string) => `users/${userId}/`;
const keyProof = (userId: string) => `${userFolder(userId)}key-proof`;
const sessionsFolder = (userId: string) => `${userFolder(userId)}sessions/`;
const sessionFolder = (userId: string, id: string) =>
    `${sessionsFolder(userId)}${id}/`;
/** Of one length, so that they are listed in their order. */
const partName = (offset: number) =>
    `parts/${String(offset).padStart(12, "0")}`;

/** From the names under the folder of a user's sessions. */
const toCopies = (objects: _Object[], folder: string): SessionCopy[] => {
    const copies = new Map<string, SessionCopy>();
    for (const { Key = "", ETag = "", Size = 0 } of objects) {
        const [id = "", kind, offset] = Key.slice(folder.length).split("/");
        const copy = copies.get(id) ?? {
            id,
            parts: [],
            offset: 0,
            detailsTag: null,
            deleted: false,
        };
        copies.set(id, copy);
        if (kind === "deleted") copy.deleted = true;
        if (kind === "details") copy.detailsTag = ETag;
        if (kind === "parts") {
            copy.parts.push(Number(offset));
            copy.offset = Number(offset) + Size;
        }
    }
    return [...copies.values()];
};

@Injectable()
export class S3SessionCopyStorage
    implements SessionCopyStorage, OnModuleDestroy
{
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

    async findByUser(userId: string): Promise<UserCopies> {
        const objects = await this.list(userFolder(userId));
        const folder = sessionsFolder(userId);
        return {
            hasKeyProof: objects.some((o) => o.Key === keyProof(userId)),
            sessions: toCopies(
                objects.filter((o) => o.Key?.startsWith(folder)),
                folder,
            ),
            size: objects.reduce((sum, o) => sum + (o.Size ?? 0), 0),
        };
    }

    async findOne(userId: string, id: string): Promise<SessionCopy | null> {
        const objects = await this.list(sessionFolder(userId, id));
        return toCopies(objects, sessionsFolder(userId))[0] ?? null;
    }

    readPart(userId: string, id: string, offset: number) {
        return this.read(sessionFolder(userId, id) + partName(offset));
    }

    addPart(userId: string, id: string, offset: number, content: Uint8Array) {
        return this.add(sessionFolder(userId, id) + partName(offset), content);
    }

    readDetails(userId: string, id: string) {
        return this.read(`${sessionFolder(userId, id)}details`);
    }

    async saveDetails(userId: string, id: string, content: Uint8Array) {
        const { client, bucket } = this.ready();
        const { ETag = "" } = await client.send(
            new PutObjectCommand({
                Bucket: bucket,
                Key: `${sessionFolder(userId, id)}details`,
                Body: content,
            }),
        );
        return ETag;
    }

    readKeyProof(userId: string) {
        return this.read(keyProof(userId));
    }

    addKeyProof(userId: string, content: Uint8Array) {
        return this.add(keyProof(userId), content);
    }

    async delete(userId: string, id: string): Promise<void> {
        const folder = sessionFolder(userId, id);
        // First: whatever happens next, it is deleted.
        await this.add(`${folder}deleted`, new Uint8Array());
        await this.remove(
            (await this.list(folder)).filter(
                (o) => o.Key !== `${folder}deleted`,
            ),
        );
    }

    async deleteByUser(userId: string): Promise<void> {
        await this.remove(await this.list(userFolder(userId)));
    }

    private async list(prefix: string): Promise<_Object[]> {
        const { client, bucket } = this.ready();
        const objects: _Object[] = [];
        for await (const { Contents = [] } of paginateListObjectsV2(
            { client },
            { Bucket: bucket, Prefix: prefix },
        ))
            objects.push(...Contents);
        return objects;
    }

    private async read(key: string): Promise<Uint8Array | null> {
        const { client, bucket } = this.ready();
        try {
            const { Body } = await client.send(
                new GetObjectCommand({ Bucket: bucket, Key: key }),
            );
            return (await Body?.transformToByteArray()) ?? null;
        } catch (error) {
            if (error instanceof NoSuchKey) return null;
            throw error;
        }
    }

    /** False: there is something of this name. */
    private async add(key: string, content: Uint8Array): Promise<boolean> {
        const { client, bucket } = this.ready();
        try {
            await client.send(
                new PutObjectCommand({
                    Bucket: bucket,
                    Key: key,
                    Body: content,
                    IfNoneMatch: "*",
                }),
            );
            return true;
        } catch (error) {
            // 409: another one is being written right now.
            const status =
                error instanceof S3ServiceException &&
                error.$metadata.httpStatusCode;
            if (status === 412 || status === 409) return false;
            throw error;
        }
    }

    private async remove(objects: _Object[]): Promise<void> {
        const { client, bucket } = this.ready();
        for (let at = 0; at < objects.length; at += DELETED_AT_ONCE)
            await Promise.all(
                objects
                    .slice(at, at + DELETED_AT_ONCE)
                    .map(({ Key }) =>
                        client.send(
                            new DeleteObjectCommand({ Bucket: bucket, Key }),
                        ),
                    ),
            );
    }

    private ready() {
        if (!this.client || !S3) throw new StorageNotSetUpError();
        return { client: this.client, bucket: S3.bucket };
    }
}
