import { ServerDomainModule } from "@/domain/server/server.module";
import { Module } from "@nestjs/common";
import { ServerController } from "./server.controller";

@Module({
    imports: [ServerDomainModule],
    controllers: [ServerController],
})
export class ServerExternalModule {}
