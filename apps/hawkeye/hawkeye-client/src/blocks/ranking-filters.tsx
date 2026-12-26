import { SURFACE_IDS, SURFACES, TYPE_IDS, TYPES } from "@/utils/kinds";
import type { RankingSearch } from "@/utils/ranking-search";
import { FIRST_SEASON, seasonDates, seasonOf } from "@/utils/ranking-search";
import { useEffect, useState } from "react";
import { FilterChips } from "./components/filter-chips";

interface RankingFiltersProps {
    search: RankingSearch;
    onChange: (change: Partial<RankingSearch>) => void;
}

const THIS_SEASON = new Date().getFullYear();
const SEASONS = Array.from(
    { length: THIS_SEASON - FIRST_SEASON + 1 },
    (_, i) => THIS_SEASON - i,
);
const SEARCH_DELAY_MS = 250;

export const RankingFilters = ({ search, onChange }: RankingFiltersProps) => {
    const { types = [], surfaces = [], from, to, by = "type" } = search;
    const isPeriod = !!from && !!to;
    const season = seasonOf(search);
    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Points" className="flex gap-1.5">
                    <button
                        type="button"
                        className="chip"
                        aria-pressed={!isPeriod}
                        onClick={() =>
                            onChange({ from: undefined, to: undefined })
                        }
                    >
                        Live ranking
                    </button>
                    <button
                        type="button"
                        className="chip"
                        aria-pressed={isPeriod}
                        onClick={() =>
                            isPeriod || onChange(seasonDates(THIS_SEASON))
                        }
                    >
                        Won in a period
                    </button>
                </div>
                {isPeriod && (
                    <Period
                        // Typed dates start again from those of the address.
                        key={`${from} ${to}`}
                        from={from}
                        to={to}
                        season={season}
                        onChange={onChange}
                    />
                )}
                <PlayerSearch
                    value={search.player ?? ""}
                    onChange={(player) => onChange({ player })}
                />
            </div>
            <FilterChips
                label="Type of tournament"
                chips={TYPE_IDS.map((id) => ({ id, ...TYPES[id] }))}
                selected={types}
                isLegend={by === "type"}
                onChange={(ids) => onChange({ types: ids })}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <FilterChips
                    label="Surface"
                    chips={SURFACE_IDS.map((id) => ({ id, ...SURFACES[id] }))}
                    selected={surfaces}
                    isLegend={by === "surface"}
                    onChange={(ids) => onChange({ surfaces: ids })}
                />
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    Colour bars by
                    <select
                        className="field"
                        value={by}
                        onChange={({ target }) =>
                            onChange({
                                by:
                                    target.value === "surface"
                                        ? "surface"
                                        : undefined,
                            })
                        }
                    >
                        <option value="type">type</option>
                        <option value="surface">surface</option>
                    </select>
                </label>
            </div>
        </div>
    );
};

interface PeriodProps {
    from: string;
    to: string;
    season: number | null;
    onChange: RankingFiltersProps["onChange"];
}

const Period = ({ from, to, season, onChange }: PeriodProps) => {
    const [dates, setDates] = useState({ from, to });
    const isValid = !!dates.from && !!dates.to && dates.from <= dates.to;
    // Not at each key: a year being typed is a valid date too.
    const apply = () => {
        if (isValid && (dates.from !== from || dates.to !== to)) {
            onChange(dates);
        }
    };
    const input = (side: "from" | "to", label: string) => (
        <input
            type="date"
            aria-label={label}
            aria-invalid={!isValid}
            className="field aria-invalid:border-destructive"
            min={`${FIRST_SEASON}-01-01`}
            value={dates[side]}
            onChange={({ target }) =>
                setDates({ ...dates, [side]: target.value })
            }
            onBlur={apply}
            onKeyDown={({ key }) => key === "Enter" && apply()}
        />
    );
    return (
        <div className="flex flex-wrap items-center gap-2 text-sm">
            <select
                aria-label="Season"
                className="field"
                value={season ?? ""}
                onChange={({ target }) =>
                    onChange(seasonDates(Number(target.value)))
                }
            >
                {season === null && <option value="">Other dates</option>}
                {SEASONS.map((year) => (
                    <option key={year}>{year}</option>
                ))}
            </select>
            {input("from", "From")}
            <span className="text-muted-foreground">to</span>
            {input("to", "To")}
        </div>
    );
};

interface PlayerSearchProps {
    value: string;
    onChange: (value: string | undefined) => void;
}

const PlayerSearch = ({ value, onChange }: PlayerSearchProps) => {
    const [text, setText] = useState(value);
    useEffect(() => {
        if (text === value) return;
        const timer = setTimeout(
            () => onChange(text || undefined),
            SEARCH_DELAY_MS,
        );
        return () => clearTimeout(timer);
    }, [text, value, onChange]);
    return (
        <input
            type="search"
            aria-label="Find a player"
            placeholder="Find a player"
            className="field w-full sm:ml-auto sm:w-48"
            value={text}
            onChange={({ target }) => setText(target.value)}
        />
    );
};
