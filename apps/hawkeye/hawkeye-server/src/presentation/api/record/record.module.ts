import { RecordDomainModule } from "@/domain/record/record.module";
import { Module } from "@nestjs/common";
import { RecordController } from "./record.controller";

@Module({
    imports: [RecordDomainModule],
    controllers: [RecordController],
})
export class RecordApiModule {}
