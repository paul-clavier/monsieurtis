import { SessionCopyDomainModule } from "@/domain/session-copy/session-copy.module";
import { Module } from "@nestjs/common";
import { SessionCopyController } from "./session-copy.controller";

@Module({
    imports: [SessionCopyDomainModule],
    controllers: [SessionCopyController],
})
export class SessionCopyExternalModule {}
