/** Reads a CSV with a header, quotes included. Missing cells are "". */
export function parseCsv(text: string): Record<string, string>[] {
    const lines = splitRows(text);
    const header = lines.shift();
    if (!header) return [];
    const rows: Record<string, string>[] = [];
    for (const cells of lines) {
        if (cells.length === 1 && cells[0] === "") continue;
        const row: Record<string, string> = {};
        for (let i = 0; i < header.length; i++) {
            row[header[i]!] = cells[i] ?? "";
        }
        rows.push(row);
    }
    return rows;
}

function splitRows(text: string): string[][] {
    const rows: string[][] = [];
    let position = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    while (position < text.length) {
        let end = text.indexOf("\n", position);
        if (end === -1) end = text.length;
        const line = text.slice(position, end);
        // Most lines have no quote: only the others need the slow way.
        if (!line.includes('"')) {
            rows.push(line.replace(/\r$/, "").split(","));
            position = end + 1;
            continue;
        }
        const { cells, next } = readQuotedRow(text, position);
        rows.push(cells);
        position = next;
    }
    return rows;
}

function readQuotedRow(text: string, start: number) {
    const cells: string[] = [];
    let cell = "";
    let isQuoted = false;
    let i = start;
    for (; i < text.length; i++) {
        const char = text[i]!;
        if (isQuoted) {
            if (char !== '"') cell += char;
            else if (text[i + 1] === '"') {
                cell += '"';
                i++;
            } else isQuoted = false;
        } else if (char === '"' && cell === "") isQuoted = true;
        else if (char === ",") {
            cells.push(cell);
            cell = "";
        } else if (char === "\n") break;
        else if (char !== "\r") cell += char;
    }
    cells.push(cell);
    return { cells, next: i + 1 };
}

export const toInt = (value: string | undefined): number | null => {
    if (!value) return null;
    const number = Number.parseInt(value, 10);
    return Number.isNaN(number) ? null : number;
};
