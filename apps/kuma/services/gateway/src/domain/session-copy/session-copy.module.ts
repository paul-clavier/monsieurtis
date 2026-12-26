import { S3Module } from "@/infrastructure/s3/s3.module";
import { Module } from "@nestjs/common";
import { AddKeyProofUseCase } from "../use-cases/mutate/add-key-proof.use-case";
import { AddSessionPartUseCase } from "../use-cases/mutate/add-session-part.use-case";
import { DeleteSessionCopiesUseCase } from "../use-cases/mutate/delete-session-copies.use-case";
import { DeleteSessionCopyUseCase } from "../use-cases/mutate/delete-session-copy.use-case";
import { SaveSessionDetailsUseCase } from "../use-cases/mutate/save-session-details.use-case";
import { FetchSessionCopiesUseCase } from "../use-cases/query/fetch-session-copies.use-case";
import { FetchSessionCopyUseCase } from "../use-cases/query/fetch-session-copy.use-case";
import { ReadKeyProofUseCase } from "../use-cases/query/read-key-proof.use-case";
import { ReadSessionCopyUseCase } from "../use-cases/query/read-session-copy.use-case";

const USE_CASES = [
    AddKeyProofUseCase,
    AddSessionPartUseCase,
    DeleteSessionCopiesUseCase,
    DeleteSessionCopyUseCase,
    SaveSessionDetailsUseCase,
    FetchSessionCopiesUseCase,
    FetchSessionCopyUseCase,
    ReadKeyProofUseCase,
    ReadSessionCopyUseCase,
];

@Module({
    providers: [...USE_CASES],
    imports: [S3Module],
    exports: [...USE_CASES],
})
export class SessionCopyDomainModule {}
