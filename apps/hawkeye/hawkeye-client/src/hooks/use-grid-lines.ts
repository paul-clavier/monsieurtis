import { groupsQuery, rowsQuery } from "@/api/datasets";
import type { ExploreView } from "@/utils/explore-search";
import { groupFilter } from "@/utils/explore-search";
import type {
    Cell,
    DatasetGroup,
    DatasetGroups,
    DatasetRows,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    COUNT,
    MOST_PAGES,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import type { UseQueryResult } from "@tanstack/react-query";
import { useQueries } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

/** A line of the grid, from top to bottom. */
export type Line = { id: string; depth: number } & (
    | { kind: "row"; cells: Cell[]; no: number }
    | { kind: "group"; path: Cell[]; group: DatasetGroup; isOpen: boolean }
    /** Its place is that of the next page, asked for once it is seen. */
    | { kind: "more"; path: Cell[]; isLoading: boolean }
    | { kind: "note"; text: string }
);

const ROOT: Cell[] = [];
const idOf = (path: Cell[]) => JSON.stringify(path);

/** The keys of the groups around a section, and how many of its pages. */
interface Section {
    path: Cell[];
    pages: number;
}

/**
 * The groups that are open, with what is in them. A section is what is inside a
 * group: other groups, or rows. The first one holds everything.
 */
export function useGridLines(view: ExploreView) {
    const viewId = JSON.stringify(view);
    const [open, setOpen] = useState<{ of: string; sections: Section[] }>({
        of: viewId,
        sections: [],
    });
    // Another view starts closed.
    const sections = useMemo(
        () =>
            open.of === viewId && open.sections.length > 0
                ? open.sections
                : [{ path: ROOT, pages: 1 }],
        [open, viewId],
    );
    const change = useCallback(
        (next: (current: Section[]) => Section[]) =>
            setOpen((current) => ({
                of: viewId,
                sections: next(
                    current.of === viewId && current.sections.length > 0
                        ? current.sections
                        : [{ path: ROOT, pages: 1 }],
                ),
            })),
        [viewId],
    );

    const toggle = useCallback(
        (path: Cell[]) =>
            change((current) =>
                current.some((section) => idOf(section.path) === idOf(path))
                    ? current.filter(
                          (section) =>
                              // With those inside it.
                              idOf(section.path.slice(0, path.length)) !==
                              idOf(path),
                      )
                    : [...current, { path, pages: 1 }],
            ),
        [change],
    );
    const loadMore = useCallback(
        (path: Cell[]) =>
            change((current) =>
                current.map((section) =>
                    idOf(section.path) === idOf(path)
                        ? { ...section, pages: section.pages + 1 }
                        : section,
                ),
            ),
        [change],
    );

    const asked = sections.flatMap(({ path, pages }) =>
        Array.from({ length: pages }, (_, page) => ({ path, page })),
    );
    const results = useQueries({
        queries: asked.map(({ path, page }) => toQuery(view, path, page)),
    });

    const pagesOf = new Map<string, typeof results>();
    asked.forEach(({ path }, i) => {
        const pages = pagesOf.get(idOf(path)) ?? [];
        pagesOf.set(idOf(path), [...pages, results[i]!]);
    });
    return { lines: toLines(ROOT, pagesOf), toggle, loadMore };
}

function toQuery(view: ExploreView, path: Cell[], page: number) {
    const { id, columns, groups, sort, summaries } = view;
    const filters = [
        ...view.filters,
        ...path.map((key, i) => groupFilter(id, groups[i]!, key)),
    ];
    const groupBy = groups[path.length];
    if (!groupBy) return rowsQuery(id, { columns, filters, sort, page });
    const shown = Object.fromEntries(
        Object.entries(summaries).filter(([column]) =>
            columns.includes(column),
        ),
    );
    const canSort =
        sort && [groupBy, ...Object.keys(shown)].includes(sort.column);
    return groupsQuery(id, {
        filters,
        groupBy,
        summaries: shown,
        sort: canSort ? sort : { column: COUNT, isDescending: true },
        page,
    });
}

function toLines(
    path: Cell[],
    pagesOf: Map<string, UseQueryResult<DatasetRows | DatasetGroups>[]>,
): Line[] {
    const id = idOf(path);
    const depth = path.length;
    const pages = pagesOf.get(id) ?? [];
    const lines: Line[] = [];
    let no = 0;
    for (const { data } of pages) {
        if (!data) continue;
        if ("rows" in data) {
            for (const cells of data.rows) {
                no++;
                lines.push({ id: `${id}${no}`, kind: "row", depth, cells, no });
            }
            continue;
        }
        for (const group of data.groups) {
            const inside = [...path, group.key];
            const isOpen = pagesOf.has(idOf(inside));
            lines.push({
                id: idOf(inside),
                kind: "group",
                depth,
                path: inside,
                group,
                isOpen,
            });
            if (isOpen) lines.push(...toLines(inside, pagesOf));
        }
    }
    const last = pages.at(-1);
    const note = (text: string) =>
        lines.push({ id: `${id} note`, kind: "note", depth, text });
    if (last?.error) note(last.error.message);
    else if (last?.data && lines.length === 0) note("Nothing matches");
    else if (!last?.data || last.data.hasMore) {
        if (pages.length > MOST_PAGES) {
            note("There are more: filter or group them to see the others");
        } else {
            const isLoading = !last?.data;
            lines.push({
                id: `${id} more`,
                kind: "more",
                depth,
                path,
                isLoading,
            });
        }
    }
    return lines;
}
