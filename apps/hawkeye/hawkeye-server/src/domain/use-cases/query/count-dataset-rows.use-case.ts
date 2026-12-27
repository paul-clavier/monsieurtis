import { checkFilters } from "@/domain/dataset/dataset.checks";
import type { DatasetRepository } from "@/domain/dataset/dataset.repository";
import { DATASET_REPOSITORY } from "@/domain/injection-tokens";
import type { DatasetId } from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type { DatasetFilter } from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface CountDatasetRowsPort {
    id: DatasetId;
    filters: DatasetFilter[];
}

@Injectable()
export class CountDatasetRowsUseCase implements UseCase<
    CountDatasetRowsPort,
    number
> {
    constructor(
        @Inject(DATASET_REPOSITORY)
        private readonly datasets: DatasetRepository,
    ) {}

    async execute({ id, filters }: CountDatasetRowsPort): Promise<number> {
        checkFilters(id, filters);
        return this.datasets.count(id, filters);
    }
}
