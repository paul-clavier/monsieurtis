import { seasonQuery, seasonsQuery } from "@/api/palmares";
import { FilterChips } from "@/blocks/components/filter-chips";
import { Message } from "@/blocks/components/message";
import { SeasonTable } from "@/blocks/palmares/season-table";
import { usePageMeta } from "@/hooks/use-page-meta";
import { SURFACE_IDS, SURFACES } from "@/utils/kinds";
import type { PalmaresSearch } from "@/utils/palmares-search";
import { LEVEL_IDS, LEVELS } from "@/utils/palmares-search";
import {
    PALMARES_META,
    seasonMeta,
} from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import { Button } from "@monsieurtis/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { NotFoundPage } from "./not-found-page";

interface PalmaresPageProps {
    /** Null: the last one. */
    year: number | null;
    search: PalmaresSearch;
}

export const PalmaresPage = ({ year, search }: PalmaresPageProps) => {
    const navigate = useNavigate();
    const seasons = useQuery(seasonsQuery);
    const season = year ?? seasons.data?.[0];
    const { data, error, isPlaceholderData, refetch } = useQuery({
        ...seasonQuery(season ?? 0, search),
        enabled: season !== undefined,
    });
    usePageMeta(year ? seasonMeta(year) : PALMARES_META);

    const show = (nextSeason: number, changes: Partial<PalmaresSearch>) => {
        const next = { ...search, ...changes };
        if (!next.levels?.length) next.levels = undefined;
        if (!next.surfaces?.length) next.surfaces = undefined;
        void navigate({
            to: "/palmares/$season",
            params: { season: String(nextSeason) },
            search: next,
            // Another season is another page: the back button returns to it.
            replace: nextSeason === season,
            resetScroll: false,
        });
    };

    const failed = seasons.error ?? error;
    if (failed) {
        return (
            <Message title="The palmares didn't load" detail={failed.message}>
                <Button
                    onClick={() =>
                        void (seasons.error ? seasons.refetch() : refetch())
                    }
                >
                    Try again
                </Button>
            </Message>
        );
    }
    if (!season || !seasons.data) return <Message title="Loading…" />;
    if (!seasons.data.includes(season)) return <NotFoundPage />;
    const change = (changes: Partial<PalmaresSearch>) => show(season, changes);
    return (
        <div className="flex flex-col gap-5 pt-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold">
                        Palmares {season}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Who won each tournament, against whom, and for how many
                        ATP points. Open one to see its draw.
                    </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    Season
                    <select
                        className="field text-foreground"
                        value={season}
                        onChange={({ target }) =>
                            show(Number(target.value), { open: undefined })
                        }
                    >
                        {seasons.data.map((other) => (
                            <option key={other}>{other}</option>
                        ))}
                    </select>
                </label>
            </div>
            <div className="flex flex-col gap-3">
                <FilterChips
                    label="Level"
                    allLabel="ATP Tour"
                    chips={LEVEL_IDS.map((id) => ({ id, ...LEVELS[id] }))}
                    selected={search.levels ?? []}
                    onChange={(levels) => change({ levels })}
                />
                <FilterChips
                    label="Surface"
                    chips={SURFACE_IDS.map((id) => ({ id, ...SURFACES[id] }))}
                    selected={search.surfaces ?? []}
                    onChange={(surfaces) => change({ surfaces })}
                />
            </div>
            {!data ? (
                <Message title="Loading…" />
            ) : data.length === 0 ? (
                <Message
                    title="No tournament found"
                    detail="No tournament of this season has this level and this surface."
                />
            ) : (
                <div
                    className={`transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`}
                >
                    <SeasonTable
                        tournaments={data}
                        open={search.open}
                        onOpen={(open) => change({ open })}
                    />
                </div>
            )}
        </div>
    );
};
