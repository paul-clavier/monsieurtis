import { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { sendSignedIn } from "./signed-in";

export async function runSql(sql: string): Promise<SqlRows> {
    const response = await sendSignedIn("/playground/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql }),
    });
    return SqlRows.parse(await response.json());
}
