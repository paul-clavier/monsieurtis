import { PalmaresDomainModule } from "@/domain/palmares/palmares.module";
import { Module } from "@nestjs/common";
import { PalmaresController } from "./palmares.controller";

@Module({
    imports: [PalmaresDomainModule],
    controllers: [PalmaresController],
})
export class PalmaresApiModule {}
