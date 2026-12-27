import { checkGroupsQuery } from "@/domain/dataset/dataset.checks";
import type { DatasetRepository } from "@/domain/dataset/dataset.repository";
import { DATASET_REPOSITORY } from "@/domain/injection-tokens";
import type {
    DatasetGroups,
    DatasetId,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type { DatasetGroupsQuery } from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export type FetchDatasetGroupsPort = DatasetGroupsQuery & { id: DatasetId };

@Injectable()
export class FetchDatasetGroupsUseCase implements UseCase<
    FetchDatasetGroupsPort,
    DatasetGroups
> {
    constructor(
        @Inject(DATASET_REPOSITORY)
        private readonly datasets: DatasetRepository,
    ) {}

    async execute({
        id,
        ...query
    }: FetchDatasetGroupsPort): Promise<DatasetGroups> {
        checkGroupsQuery(id, query);
        return this.datasets.findGroups(id, query);
    }
}
