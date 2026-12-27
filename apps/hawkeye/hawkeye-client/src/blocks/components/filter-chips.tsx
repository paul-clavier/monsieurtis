interface Chip<TId extends string> {
    id: TId;
    label: string;
    color: string;
}

interface FilterChipsProps<TId extends string> {
    label: string;
    chips: Chip<TId>[];
    /** None: all of them, or what `allLabel` says. */
    selected: TId[];
    allLabel?: string;
    /** The colours of the bars: the chips are then their legend. */
    isLegend?: boolean;
    onChange: (selected: TId[]) => void;
}

export const FilterChips = <TId extends string>({
    label,
    chips,
    selected,
    allLabel = "All",
    isLegend = false,
    onChange,
}: FilterChipsProps<TId>) => (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        <button
            type="button"
            aria-pressed={selected.length === 0}
            className="chip"
            onClick={() => onChange([])}
        >
            {allLabel}
        </button>
        {chips.map(({ id, label: name, color }) => {
            const isSelected = selected.includes(id);
            return (
                <button
                    key={id}
                    type="button"
                    aria-pressed={isSelected}
                    className="chip"
                    onClick={() =>
                        onChange(
                            isSelected
                                ? selected.filter((other) => other !== id)
                                : [...selected, id],
                        )
                    }
                >
                    {isLegend && (
                        <span
                            aria-hidden
                            className="size-2.5 rounded-[3px]"
                            style={{ background: color }}
                        />
                    )}
                    {name}
                </button>
            );
        })}
    </div>
);
