import { Module } from "@nestjs/common";
import { ImportDomainModule } from "./domain/import.module";
import { PipelineTask } from "./presentation/task/pipeline.task";

@Module({ imports: [ImportDomainModule], providers: [PipelineTask] })
export class PipelineModule {}
