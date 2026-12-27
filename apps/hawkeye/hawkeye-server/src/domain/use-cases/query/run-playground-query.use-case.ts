import type { SqlReader } from "@/domain/agent/sql-reader";
import { SQL_READER } from "@/domain/injection-tokens";
import { Turnstile } from "@/domain/playground/turnstile";
import { UnavailableError } from "@/utils/errors";
import type { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface RunPlaygroundQueryPort {
    visitor: string;
    sql: string;
}

/** The SQL of a person: under the same guard as the agent's. */
@Injectable()
export class RunPlaygroundQueryUseCase implements UseCase<
    RunPlaygroundQueryPort,
    SqlRows
> {
    private readonly turnstile = new Turnstile({ running: 2, perMinute: 20 });

    constructor(@Inject(SQL_READER) private readonly reader: SqlReader) {}

    async execute({ visitor, sql }: RunPlaygroundQueryPort): Promise<SqlRows> {
        if (!this.reader.isAvailable) {
            throw new UnavailableError("The playground isn't switched on yet.");
        }
        return this.turnstile.pass(visitor, () => this.reader.read(sql));
    }
}
