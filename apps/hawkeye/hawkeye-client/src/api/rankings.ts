import { categoriesOf } from "@/utils/kinds";
import type { RankingSearch } from "@/utils/ranking-search";
import type {
    PlayerRanking,
    Ranking,
} from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { get } from "./http";

function toQuery(search: RankingSearch, withPage: boolean): string {
    const query = new URLSearchParams();
    const categories = categoriesOf(search.types ?? []);
    if (categories.length > 0) query.set("categories", categories.join(","));
    if (search.surfaces?.length) {
        query.set("surfaces", search.surfaces.join(","));
    }
    if (search.from && search.to) {
        query.set("from", search.from);
        query.set("to", search.to);
    }
    if (withPage && search.player) query.set("search", search.player);
    if (withPage && search.limit) query.set("limit", String(search.limit));
    return query.toString();
}

export const rankingQuery = (search: RankingSearch) => {
    const query = toQuery(search, true);
    return queryOptions({
        queryKey: ["rankings", query],
        queryFn: ({ signal }) => get<Ranking>(`/rankings?${query}`, signal),
        // The table stays while a filter changes it.
        placeholderData: keepPreviousData,
    });
};

export const playerRankingQuery = (playerId: number, search: RankingSearch) => {
    const query = toQuery(search, false);
    return queryOptions({
        queryKey: ["rankings", "player", playerId, query],
        queryFn: ({ signal }) =>
            get<PlayerRanking>(
                `/rankings/players/${playerId}?${query}`,
                signal,
            ),
    });
};
