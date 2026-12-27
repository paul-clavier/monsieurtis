import { countQuery } from "@/api/datasets";
import { DataGrid } from "@/blocks/explore/data-grid";
import { ExploreToolbar } from "@/blocks/explore/explore-toolbar";
import { SqlPlayground } from "@/blocks/explore/sql-playground";
import { useGridLines } from "@/hooks/use-grid-lines";
import { usePageMeta } from "@/hooks/use-page-meta";
import type { ExploreSearch } from "@/utils/explore-search";
import { toView } from "@/utils/explore-search";
import {
    DATASET_IDS,
    DATASETS,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import { EXPLORE_META } from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";

const route = getRouteApi("/explore");

export const ExplorePage = () => {
    usePageMeta(EXPLORE_META);
    const search = route.useSearch();
    const navigate = route.useNavigate();
    const view = useMemo(() => toView(search), [search]);
    const { lines, toggle, loadMore } = useGridLines(view);
    const { data } = useQuery(countQuery(view.id, view.filters));
    const change = useCallback(
        (changes: Partial<ExploreSearch>) =>
            void navigate({
                search: (current) => {
                    const next = { ...current, ...changes };
                    if (!next.filters?.length) next.filters = undefined;
                    if (!next.groups?.length) next.groups = undefined;
                    return next;
                },
                replace: true,
                resetScroll: false,
            }),
        [navigate],
    );
    return (
        <div data-wide className="flex flex-col gap-4 pt-1 pb-4">
            <h1 className="sr-only">Explore</h1>
            <SqlPlayground />
            {/* As a spreadsheet: it takes the rest of the window, and scrolls inside. */}
            <section
                aria-label="Tables"
                className="flex h-[calc(100dvh-13.5rem)] min-h-112 flex-col gap-2"
            >
                <nav
                    aria-label="Data"
                    className="flex shrink-0 gap-1 overflow-x-auto border-b"
                >
                    {DATASET_IDS.map((id) => (
                        <button
                            key={id}
                            type="button"
                            aria-current={id === view.id}
                            title={`A row is ${DATASETS[id].description}`}
                            className="-mb-px cursor-pointer border-b-2 border-transparent px-2.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=true]:border-foreground aria-[current=true]:text-foreground"
                            onClick={() =>
                                void navigate({ search: { data: id } })
                            }
                        >
                            {DATASETS[id].label}
                        </button>
                    ))}
                </nav>
                <ExploreToolbar view={view} onChange={change} />
                <DataGrid
                    // Another dataset starts from its first line, with no selection.
                    key={view.id}
                    view={view}
                    lines={lines}
                    total={data?.count}
                    onChange={change}
                    onToggle={toggle}
                    onMore={loadMore}
                />
            </section>
        </div>
    );
};
