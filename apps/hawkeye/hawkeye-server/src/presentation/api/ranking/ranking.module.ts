import { RankingDomainModule } from "@/domain/ranking/ranking.module";
import { Module } from "@nestjs/common";
import { RankingController } from "./ranking.controller";

@Module({
    imports: [RankingDomainModule],
    controllers: [RankingController],
})
export class RankingApiModule {}
