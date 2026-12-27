import type { TennisRecordWithHolders } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { queryOptions } from "@tanstack/react-query";
import { get } from "./http";

export const recordsQuery = queryOptions({
    queryKey: ["records"],
    queryFn: ({ signal }) => get<TennisRecordWithHolders[]>("/records", signal),
    staleTime: 5 * 60_000,
});
