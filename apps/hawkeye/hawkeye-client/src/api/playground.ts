import { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { send } from "./http";

export async function runSql(sql: string): Promise<SqlRows> {
    const response = await send("/playground/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql }),
    });
    return SqlRows.parse(await response.json());
}
