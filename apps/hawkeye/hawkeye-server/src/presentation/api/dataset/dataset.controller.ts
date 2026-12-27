import { CountDatasetRowsUseCase } from "@/domain/use-cases/query/count-dataset-rows.use-case";
import { FetchDatasetGroupsUseCase } from "@/domain/use-cases/query/fetch-dataset-groups.use-case";
import { FetchDatasetRowsUseCase } from "@/domain/use-cases/query/fetch-dataset-rows.use-case";
import {
    DATASET_IDS,
    type DatasetGroups,
    type DatasetId,
    type DatasetRows,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    DatasetGroupsQuery,
    DatasetRowsQuery,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import {
    BadRequestException,
    Controller,
    Get,
    Header,
    Param,
    type PipeTransform,
    Query,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { z } from "zod";
import { CACHED } from "../cache";

/** A search has lists in it: it comes as JSON, in `?q=`. */
class JsonPipe implements PipeTransform {
    transform(text: unknown): unknown {
        try {
            return JSON.parse(String(text));
        } catch {
            throw new BadRequestException("`q` isn't JSON");
        }
    }
}

const Id = z.enum(DATASET_IDS);
const Filters = DatasetRowsQuery.pick({ filters: true });

@Controller("datasets/:id")
export class DatasetController {
    constructor(
        private readonly fetchRows: FetchDatasetRowsUseCase,
        private readonly fetchGroups: FetchDatasetGroupsUseCase,
        private readonly countRows: CountDatasetRowsUseCase,
    ) {}

    @Get("rows")
    @Header(...CACHED)
    findRows(
        @Param("id", new ZodValidationPipe(Id)) id: DatasetId,
        @Query("q", JsonPipe, new ZodValidationPipe(DatasetRowsQuery))
        query: DatasetRowsQuery,
    ): Promise<DatasetRows> {
        return this.fetchRows.execute({ ...query, id });
    }

    @Get("groups")
    @Header(...CACHED)
    findGroups(
        @Param("id", new ZodValidationPipe(Id)) id: DatasetId,
        @Query("q", JsonPipe, new ZodValidationPipe(DatasetGroupsQuery))
        query: DatasetGroupsQuery,
    ): Promise<DatasetGroups> {
        return this.fetchGroups.execute({ ...query, id });
    }

    /** Apart from the rows: it may take longer. */
    @Get("count")
    @Header(...CACHED)
    async count(
        @Param("id", new ZodValidationPipe(Id)) id: DatasetId,
        @Query("q", JsonPipe, new ZodValidationPipe(Filters))
        { filters }: z.infer<typeof Filters>,
    ): Promise<{ count: number }> {
        return { count: await this.countRows.execute({ id, filters }) };
    }
}
