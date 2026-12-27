import { SQL_READER } from "@/domain/injection-tokens";
import { Module } from "@nestjs/common";
import { PostgresSqlReader } from "./sql-reader";

@Module({
    providers: [
        { provide: SQL_READER, useFactory: () => new PostgresSqlReader() },
    ],
    exports: [SQL_READER],
})
export class SqlReaderModule {}
