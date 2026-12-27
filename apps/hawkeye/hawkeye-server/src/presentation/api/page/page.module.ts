import { PalmaresDomainModule } from "@/domain/palmares/palmares.module";
import { RankingDomainModule } from "@/domain/ranking/ranking.module";
import { RecordDomainModule } from "@/domain/record/record.module";
import { Module } from "@nestjs/common";
import { PageController } from "./page.controller";

@Module({
    imports: [PalmaresDomainModule, RankingDomainModule, RecordDomainModule],
    controllers: [PageController],
})
export class PageApiModule {}
