import { checkRowsQuery } from "@/domain/dataset/dataset.checks";
import type { DatasetRepository } from "@/domain/dataset/dataset.repository";
import { DATASET_REPOSITORY } from "@/domain/injection-tokens";
import type {
    DatasetId,
    DatasetRows,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type { DatasetRowsQuery } from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export type FetchDatasetRowsPort = DatasetRowsQuery & { id: DatasetId };

@Injectable()
export class FetchDatasetRowsUseCase implements UseCase<
    FetchDatasetRowsPort,
    DatasetRows
> {
    constructor(
        @Inject(DATASET_REPOSITORY)
        private readonly datasets: DatasetRepository,
    ) {}

    async execute({
        id,
        ...query
    }: FetchDatasetRowsPort): Promise<DatasetRows> {
        checkRowsQuery(id, query);
        return this.datasets.findRows(id, query);
    }
}
