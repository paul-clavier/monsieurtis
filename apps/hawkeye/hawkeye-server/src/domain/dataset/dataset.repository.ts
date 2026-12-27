import type {
    DatasetGroups,
    DatasetId,
    DatasetRows,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type {
    DatasetFilter,
    DatasetGroupsQuery,
    DatasetRowsQuery,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";

/** Columns must exist, and filters be checked: see `DatasetQueryError`. */
export interface DatasetRepository {
    findRows: (id: DatasetId, query: DatasetRowsQuery) => Promise<DatasetRows>;
    findGroups: (
        id: DatasetId,
        query: DatasetGroupsQuery,
    ) => Promise<DatasetGroups>;
    count: (id: DatasetId, filters: DatasetFilter[]) => Promise<number>;
}
