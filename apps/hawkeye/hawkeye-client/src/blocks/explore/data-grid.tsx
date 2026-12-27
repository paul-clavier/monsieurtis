import type { Line } from "@/hooks/use-grid-lines";
import { formatCell } from "@/utils/cells";
import type { ExploreSearch, ExploreView } from "@/utils/explore-search";
import type { Position, Selection } from "@/utils/selection";
import { boundsOf, toTabs, totalsOf } from "@/utils/selection";
import type {
    Cell,
    ColumnType,
    DatasetColumn,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import { columnOf } from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import { ChevronRightIcon } from "lucide-react";
import type { ClipboardEvent, KeyboardEvent } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ColumnHeader } from "./column-header";

const LINE = 32;
/** Lines drawn above and below what is seen. */
const MARGIN = 12;
const GUTTER = 56;
const INDENT = 16;
const WIDTHS: Record<ColumnType, number> = {
    text: 190,
    number: 130,
    date: 120,
    enum: 130,
    boolean: 90,
};

interface DataGridProps {
    view: ExploreView;
    lines: Line[];
    /** How many rows the filters let through. */
    total: number | undefined;
    onChange: (change: Partial<ExploreSearch>) => void;
    onToggle: (path: Cell[]) => void;
    onMore: (path: Cell[]) => void;
}

export const DataGrid = ({
    view,
    lines,
    total,
    onChange,
    onToggle,
    onMore,
}: DataGridProps) => {
    const { id, columns, groups } = view;
    const scroller = useRef<HTMLDivElement>(null);
    const [seen, setSeen] = useState({ top: 0, height: 800 });
    const [widths, setWidths] = useState<Record<string, number>>({});
    const [selection, setSelection] = useState<Selection | null>(null);
    const isDragging = useRef(false);

    useLayoutEffect(() => {
        const element = scroller.current!;
        const observer = new ResizeObserver(() =>
            setSeen(({ top }) => ({ top, height: element.clientHeight })),
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        const stop = () => (isDragging.current = false);
        window.addEventListener("pointerup", stop);
        return () => window.removeEventListener("pointerup", stop);
    }, []);

    const shape = columns.map((name) => columnOf(id, name)!);
    const widthOf = (i: number) =>
        widths[`${id} ${columns[i]}`] ?? WIDTHS[shape[i]!.type];
    const first = Math.max(0, Math.floor(seen.top / LINE) - MARGIN);
    const last = Math.min(
        lines.length,
        Math.ceil((seen.top + seen.height) / LINE) + MARGIN,
    );
    const bounds = selection && boundsOf(selection);

    const cellsOf = (line: Line): Cell[] =>
        line.kind === "row"
            ? line.cells
            : line.kind === "group"
              ? columns.map((name) => line.group.summaries[name] ?? null)
              : [];
    /** With the names of the groups for a copy, but not to add them up. */
    const selected = (hasNames: boolean): Cell[][] =>
        bounds
            ? lines
                  .slice(bounds.top, bounds.bottom + 1)
                  .filter(({ kind }) => kind === "row" || kind === "group")
                  .map((line) => {
                      const cells = cellsOf(line).slice(
                          bounds.left,
                          bounds.right + 1,
                      );
                      return hasNames && line.kind === "group"
                          ? [line.group.key, line.group.count, ...cells]
                          : cells;
                  })
            : [];

    const move = (event: KeyboardEvent) => {
        if (!selection || (event.target as HTMLElement).closest("button"))
            return;
        const step = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
        }[event.key];
        if (event.key === "Escape") setSelection(null);
        if (!step) return;
        event.preventDefault();
        const to: Position = {
            line: clamp(selection.to.line + step[0]!, lines.length),
            column: clamp(selection.to.column + step[1]!, columns.length),
        };
        setSelection({ from: event.shiftKey ? selection.from : to, to });
        // It stays in sight, under the titles.
        const { current } = scroller;
        const top = to.line * LINE;
        if (top < current!.scrollTop) current!.scrollTop = top;
        const bottom = top + 2 * LINE - current!.clientHeight;
        if (bottom > current!.scrollTop) current!.scrollTop = bottom;
    };
    const copy = (event: ClipboardEvent) => {
        if (!bounds) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", toTabs(selected(true)));
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border">
            <div
                ref={scroller}
                role="grid"
                aria-rowcount={lines.length}
                aria-label="Data"
                tabIndex={0}
                className="min-h-0 flex-1 overflow-auto text-[13px] outline-none select-none"
                onScroll={({ currentTarget }) =>
                    setSeen({
                        top: currentTarget.scrollTop,
                        height: currentTarget.clientHeight,
                    })
                }
                onKeyDown={move}
                onCopy={copy}
            >
                <table
                    className="table-fixed border-separate border-spacing-0"
                    style={{
                        width: columns.reduce(
                            (sum, _, i) => sum + widthOf(i),
                            GUTTER,
                        ),
                    }}
                >
                    <colgroup>
                        <col style={{ width: GUTTER }} />
                        {columns.map((name, i) => (
                            <col key={name} style={{ width: widthOf(i) }} />
                        ))}
                    </colgroup>
                    <thead className="sticky top-0 z-20 text-xs">
                        <tr>
                            <th className="sticky left-0 z-10 border-r border-b bg-muted" />
                            {columns.map((name, i) => (
                                <ColumnHeader
                                    key={name}
                                    name={name}
                                    view={view}
                                    width={widthOf(i)}
                                    onChange={onChange}
                                    onResize={(width) =>
                                        setWidths((current) => ({
                                            ...current,
                                            [`${id} ${name}`]: width,
                                        }))
                                    }
                                />
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        <Gap lines={first} />
                        {lines.slice(first, last).map((line, i) => (
                            <GridLine
                                key={line.id}
                                line={line}
                                cells={cellsOf(line)}
                                shape={shape}
                                groupColumn={
                                    line.kind === "group"
                                        ? columnOf(id, groups[line.depth]!)!
                                        : null
                                }
                                isSelected={(column) =>
                                    !!bounds &&
                                    first + i >= bounds.top &&
                                    first + i <= bounds.bottom &&
                                    column >= bounds.left &&
                                    column <= bounds.right
                                }
                                onPress={(column, isShift) => {
                                    const to = { line: first + i, column };
                                    isDragging.current = true;
                                    setSelection({
                                        from:
                                            isShift && selection
                                                ? selection.from
                                                : to,
                                        to,
                                    });
                                }}
                                onEnter={(column) => {
                                    if (!isDragging.current) return;
                                    setSelection((current) =>
                                        current
                                            ? {
                                                  ...current,
                                                  to: {
                                                      line: first + i,
                                                      column,
                                                  },
                                              }
                                            : null,
                                    );
                                }}
                                onToggle={onToggle}
                                onMore={onMore}
                            />
                        ))}
                        <Gap lines={lines.length - last} />
                    </tbody>
                </table>
            </div>
            <StatusBar cells={selected(false).flat()} total={total} />
        </div>
    );
};

const clamp = (value: number, length: number) =>
    Math.min(Math.max(value, 0), length - 1);

/** The height of lines that aren't drawn. */
const Gap = ({ lines }: { lines: number }) =>
    lines > 0 ? (
        <tr aria-hidden>
            <td className="p-0" style={{ height: lines * LINE }} />
        </tr>
    ) : null;

interface GridLineProps {
    line: Line;
    cells: Cell[];
    shape: DatasetColumn[];
    /** That of the group's name, for a group. */
    groupColumn: DatasetColumn | null;
    isSelected: (column: number) => boolean;
    onPress: (column: number, isShift: boolean) => void;
    onEnter: (column: number) => void;
    onToggle: (path: Cell[]) => void;
    onMore: (path: Cell[]) => void;
}

const GridLine = ({
    line,
    cells,
    shape,
    groupColumn,
    isSelected,
    onPress,
    onEnter,
    onToggle,
    onMore,
}: GridLineProps) => {
    if (line.kind === "more") {
        return <MoreLine line={line} columns={shape.length} onMore={onMore} />;
    }
    if (line.kind === "note") {
        return (
            <tr style={{ height: LINE }}>
                <td className="sticky left-0 border-b bg-background" />
                <td
                    colSpan={shape.length}
                    className="border-b px-2 text-muted-foreground"
                >
                    {line.text}
                </td>
            </tr>
        );
    }
    const isGroup = line.kind === "group";
    // A group's name takes the columns before its first number.
    const firstNumber = shape.findIndex(({ type }) => type === "number");
    const span = isGroup
        ? firstNumber === -1
            ? shape.length
            : Math.max(1, firstNumber)
        : 0;
    return (
        <tr
            style={{ height: LINE }}
            className={isGroup ? "bg-muted/50" : "hover:bg-muted/40"}
            aria-level={line.depth + 1}
        >
            <td className="sticky left-0 z-10 border-r border-b bg-background px-2 text-right text-[11px] text-muted-foreground tabular-nums">
                {line.kind === "row" && line.no}
            </td>
            {groupColumn && line.kind === "group" && (
                <td colSpan={span} className="border-b p-0">
                    <button
                        type="button"
                        aria-expanded={line.isOpen}
                        className="flex h-full w-full cursor-pointer items-center gap-1.5 pr-2 text-left font-medium"
                        style={{ paddingLeft: 8 + line.depth * INDENT }}
                        onClick={() => onToggle(line.path)}
                    >
                        <ChevronRightIcon
                            className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${line.isOpen ? "rotate-90" : ""}`}
                        />
                        <span className="truncate">
                            {formatCell(line.group.key, groupColumn) ||
                                "(Empty)"}
                        </span>
                        <span className="text-xs font-normal text-muted-foreground tabular-nums">
                            {line.group.count.toLocaleString("en")}
                        </span>
                    </button>
                </td>
            )}
            {shape.slice(span).map((column, i) => {
                const index = span + i;
                const value = cells[index] ?? null;
                return (
                    <td
                        key={index}
                        role="gridcell"
                        aria-selected={isSelected(index)}
                        className={`truncate border-r border-b px-2 aria-selected:bg-[color-mix(in_oklab,var(--series-1)_22%,transparent)] ${column.type === "number" ? "text-right tabular-nums" : ""}`}
                        style={
                            index === 0 && line.depth > 0
                                ? { paddingLeft: 8 + line.depth * INDENT }
                                : undefined
                        }
                        title={
                            column.type === "text" && value
                                ? String(value)
                                : undefined
                        }
                        onPointerDown={(event) =>
                            event.button === 0 && onPress(index, event.shiftKey)
                        }
                        onPointerEnter={() => onEnter(index)}
                    >
                        {formatCell(value, column)}
                    </td>
                );
            })}
        </tr>
    );
};

interface MoreLineProps {
    line: Line & { kind: "more" };
    columns: number;
    onMore: (path: Cell[]) => void;
}

/** Asks for the next rows when it comes into sight. */
const MoreLine = ({ line, columns, onMore }: MoreLineProps) => {
    const { isLoading, path } = line;
    useEffect(() => {
        if (!isLoading) onMore(path);
    }, [isLoading, path, onMore]);
    return (
        <tr style={{ height: LINE }}>
            <td className="sticky left-0 border-b bg-background" />
            <td
                colSpan={columns}
                className="border-b px-2 text-muted-foreground"
            >
                Loading…
            </td>
        </tr>
    );
};

const numbers = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

const StatusBar = ({
    cells,
    total,
}: {
    cells: Cell[];
    total: number | undefined;
}) => {
    const { count, sum, average, min, max } = totalsOf(cells);
    const figures = [
        ["Count", count],
        ["Sum", sum],
        ["Average", average],
        ["Lowest", min],
        ["Highest", max],
    ] as const;
    return (
        <div className="flex h-8 shrink-0 items-center gap-4 overflow-x-auto border-t bg-muted/50 px-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            <span>
                {total === undefined ? "…" : `${numbers.format(total)} rows`}
            </span>
            {cells.length > 1 && (
                <span className="ml-auto flex gap-4">
                    {figures.map(
                        ([label, value]) =>
                            value !== null && (
                                <span key={label}>
                                    {label}{" "}
                                    <span className="text-foreground">
                                        {numbers.format(value)}
                                    </span>
                                </span>
                            ),
                    )}
                </span>
            )}
        </div>
    );
};
