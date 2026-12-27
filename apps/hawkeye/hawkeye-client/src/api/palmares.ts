import type { PalmaresSearch } from "@/utils/palmares-search";
import { categoriesOfLevels } from "@/utils/palmares-search";
import type {
    PalmaresTournamentWithDraw,
    PalmaresTournamentWithFinal,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { get } from "./http";

const STALE_MS = 5 * 60_000;

export const seasonsQuery = queryOptions({
    queryKey: ["palmares"],
    queryFn: ({ signal }) => get<number[]>("/palmares", signal),
    staleTime: STALE_MS,
});

export const seasonQuery = (
    season: number,
    { levels, surfaces }: PalmaresSearch,
) => {
    const query = new URLSearchParams({
        categories: categoriesOfLevels(levels).join(","),
    });
    if (surfaces?.length) query.set("surfaces", surfaces.join(","));
    return queryOptions({
        queryKey: ["palmares", season, query.toString()],
        queryFn: ({ signal }) =>
            get<PalmaresTournamentWithFinal[]>(
                `/palmares/${season}?${query}`,
                signal,
            ),
        staleTime: STALE_MS,
        // The table stays while a filter changes it.
        placeholderData: keepPreviousData,
    });
};

export const drawQuery = (season: number, slug: string) =>
    queryOptions({
        queryKey: ["palmares", season, "draw", slug],
        queryFn: ({ signal }) =>
            get<PalmaresTournamentWithDraw>(
                `/palmares/${season}/${encodeURIComponent(slug)}`,
                signal,
            ),
        staleTime: STALE_MS,
    });
