import { DatasetDomainModule } from "@/domain/dataset/dataset.module";
import { Module } from "@nestjs/common";
import { DatasetController } from "./dataset.controller";

@Module({
    imports: [DatasetDomainModule],
    controllers: [DatasetController],
})
export class DatasetApiModule {}
