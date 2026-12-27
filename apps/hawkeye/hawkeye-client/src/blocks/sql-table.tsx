import type { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";

const numbers = new Intl.NumberFormat("en", {
    maximumFractionDigits: 2,
    // A year isn't "2,026".
    useGrouping: false,
});

/** What a query gave, as it came. */
export const SqlTable = ({ rows: { columns, rows } }: { rows: SqlRows }) => (
    <div className="max-h-80 overflow-auto border-t">
        <table className="w-full text-xs">
            <thead className="sticky top-0 bg-background text-left text-muted-foreground">
                <tr>
                    {columns.map((column) => (
                        <th key={column} className="px-3 py-1.5 font-normal">
                            {column}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((row, i) => (
                    <tr key={i} className="border-t border-border/60">
                        {row.map((cell, j) => (
                            <td
                                key={j}
                                className="px-3 py-1 whitespace-nowrap tabular-nums"
                            >
                                {typeof cell === "number"
                                    ? numbers.format(cell)
                                    : String(cell ?? "")}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
);
