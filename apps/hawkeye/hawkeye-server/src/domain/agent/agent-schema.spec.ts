import {
    AGENT_TABLES,
    columnsOfTable,
} from "@monsieurtis/hawkeye-interfaces/domain/agent-schema";
import { describe, expect, it } from "vitest";

describe("columnsOfTable", () => {
    it("leaves out what is said about a column", () => {
        expect(columnsOfTable("stage")).toEqual([
            "tournament_id",
            "round",
            "points",
        ]);
        expect(columnsOfTable("match")).toContain("ending");
    });

    it.each(Object.keys(AGENT_TABLES) as (keyof typeof AGENT_TABLES)[])(
        "only gives names for %s",
        (table) => {
            for (const column of columnsOfTable(table)) {
                expect(column).toMatch(/^[a-z][a-z0-9_]*$/);
            }
        },
    );
});
