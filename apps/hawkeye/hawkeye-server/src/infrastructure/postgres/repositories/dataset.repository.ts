import type { DatasetRepository } from "@/domain/dataset/dataset.repository";
import type {
    Cell,
    DatasetGroups,
    DatasetId,
    DatasetRows,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type {
    DatasetFilter,
    DatasetGroupsQuery,
    DatasetRowsQuery,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { PAGE_SIZE } from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { Injectable } from "@nestjs/common";
import { toCountSql, toGroupsSql, toRowsSql } from "../datasets.sql";
import { PostgresService } from "../postgres.service";

@Injectable()
export class PostgresDatasetRepository implements DatasetRepository {
    constructor(private readonly postgres: PostgresService) {}

    async findRows(
        id: DatasetId,
        query: DatasetRowsQuery,
    ): Promise<DatasetRows> {
        const { sql, values } = toRowsSql(id, query);
        const rows = await this.postgres.queryCells<Cell[]>(sql, values);
        return {
            rows: rows.slice(0, PAGE_SIZE),
            hasMore: rows.length > PAGE_SIZE,
        };
    }

    async findGroups(
        id: DatasetId,
        query: DatasetGroupsQuery,
    ): Promise<DatasetGroups> {
        const { sql, values, summaries } = toGroupsSql(id, query);
        const rows = await this.postgres.queryCells<
            [Cell, number, ...(number | null)[]]
        >(sql, values);
        return {
            groups: rows
                .slice(0, PAGE_SIZE)
                .map(([key, count, ...numbers]) => ({
                    key,
                    count,
                    summaries: Object.fromEntries(
                        summaries.map((column, i) => [
                            column,
                            numbers[i] ?? null,
                        ]),
                    ),
                })),
            hasMore: rows.length > PAGE_SIZE,
        };
    }

    async count(id: DatasetId, filters: DatasetFilter[]): Promise<number> {
        const { sql, values } = toCountSql(id, filters);
        const [row] = await this.postgres.queryCells<[number]>(sql, values);
        return row![0];
    }
}
