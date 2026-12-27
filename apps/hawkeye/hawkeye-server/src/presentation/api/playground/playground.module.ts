import { PlaygroundDomainModule } from "@/domain/playground/playground.module";
import { Module } from "@nestjs/common";
import { PlaygroundController } from "./playground.controller";

@Module({
    imports: [PlaygroundDomainModule],
    controllers: [PlaygroundController],
})
export class PlaygroundApiModule {}
