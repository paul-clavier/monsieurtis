import { optionLabel, optionsOf } from "@/utils/cells";
import type { DatasetId } from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    columnOf,
    columnsOf,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type {
    DatasetFilter,
    Operator,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import {
    checkFilter,
    OPERATORS,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { Button } from "@monsieurtis/ui/components/button";
import { PlusIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const DELAY_MS = 350;

export const OPERATOR_LABELS: Record<Operator, string> = {
    contains: "contains",
    is: "is",
    isNot: "is not",
    atLeast: "at least",
    atMost: "at most",
    anyOf: "is any of",
    isEmpty: "is empty",
    isNotEmpty: "is not empty",
};

/** A new filter on a column, with nothing to compare with yet. */
export function emptyFilter(id: DatasetId, column: string): DatasetFilter {
    const { type } = columnOf(id, column)!;
    return {
        column,
        operator: OPERATORS[type][0],
        ...(type === "boolean" && { value: true }),
    };
}

interface FilterMenuProps {
    id: DatasetId;
    filters: DatasetFilter[];
    onChange: (filters: DatasetFilter[]) => void;
}

/** The filters, as they are typed: only those that make sense are applied. */
export const FilterMenu = ({ id, filters, onChange }: FilterMenuProps) => {
    const columns = columnsOf(id);
    const [draft, setDraft] = useState<DatasetFilter[]>(
        filters.length > 0 ? filters : [emptyFilter(id, firstText(id))],
    );
    const applied = useRef(JSON.stringify(filters));
    useEffect(() => {
        const valid = draft.filter((filter) => !checkFilter(id, filter));
        const next = JSON.stringify(valid);
        if (next === applied.current) return;
        const timer = setTimeout(() => {
            applied.current = next;
            onChange(valid);
        }, DELAY_MS);
        return () => clearTimeout(timer);
    }, [draft, id, onChange]);

    const change = (index: number, filter: DatasetFilter) =>
        setDraft(draft.map((other, i) => (i === index ? filter : other)));
    return (
        <div className="flex flex-col gap-2 text-sm">
            {draft.map((filter, i) => {
                const column = columns[filter.column]!;
                return (
                    <div key={i} className="flex flex-wrap items-start gap-1.5">
                        <select
                            aria-label="Column"
                            className="field w-36"
                            value={filter.column}
                            onChange={({ target }) =>
                                change(i, emptyFilter(id, target.value))
                            }
                        >
                            {Object.entries(columns).map(
                                ([name, { label }]) => (
                                    <option key={name} value={name}>
                                        {label}
                                    </option>
                                ),
                            )}
                        </select>
                        <select
                            aria-label="Comparison"
                            className="field w-28"
                            value={filter.operator}
                            onChange={({ target }) =>
                                change(i, {
                                    ...filter,
                                    operator: target.value as Operator,
                                })
                            }
                        >
                            {OPERATORS[column.type].map((operator) => (
                                <option key={operator} value={operator}>
                                    {OPERATOR_LABELS[operator]}
                                </option>
                            ))}
                        </select>
                        <FilterValue
                            id={id}
                            filter={filter}
                            onChange={(value) =>
                                change(i, { ...filter, value })
                            }
                        />
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Remove this filter"
                            onClick={() =>
                                setDraft(
                                    draft.filter((_, other) => other !== i),
                                )
                            }
                        >
                            <XIcon />
                        </Button>
                    </div>
                );
            })}
            <Button
                size="sm"
                variant="ghost"
                className="self-start"
                onClick={() =>
                    setDraft([...draft, emptyFilter(id, firstText(id))])
                }
            >
                <PlusIcon /> Add a filter
            </Button>
        </div>
    );
};

const firstText = (id: DatasetId) =>
    Object.entries(columnsOf(id)).find(([, { type }]) => type === "text")![0];

interface FilterValueProps {
    id: DatasetId;
    filter: DatasetFilter;
    onChange: (value: DatasetFilter["value"]) => void;
}

const FilterValue = ({ id, filter, onChange }: FilterValueProps) => {
    const column = columnOf(id, filter.column)!;
    const { operator, value } = filter;
    if (operator === "isEmpty" || operator === "isNotEmpty") {
        return <span className="flex-1" />;
    }
    if (column.type === "boolean") {
        return (
            <select
                aria-label="Value"
                className="field flex-1"
                value={String(value)}
                onChange={({ target }) => onChange(target.value === "true")}
            >
                <option value="true">Yes</option>
                <option value="false">No</option>
            </select>
        );
    }
    if (column.type === "enum") {
        const chosen = Array.isArray(value) ? value : [];
        return (
            <div
                role="group"
                aria-label="Values"
                className="order-last flex basis-full flex-wrap gap-1"
            >
                {optionsOf(column).map((option) => {
                    const isChosen = chosen.includes(option);
                    return (
                        <button
                            key={option}
                            type="button"
                            className="chip"
                            aria-pressed={isChosen}
                            onClick={() =>
                                onChange(
                                    isChosen
                                        ? chosen.filter((o) => o !== option)
                                        : [...chosen, option],
                                )
                            }
                        >
                            {optionLabel(option)}
                        </button>
                    );
                })}
            </div>
        );
    }
    const isNumber = column.type === "number";
    return (
        <input
            aria-label="Value"
            className="field min-w-28 flex-1"
            type={isNumber ? "number" : column.type}
            step="any"
            value={typeof value === "boolean" ? "" : (value ?? "")}
            onChange={({ target }) =>
                onChange(
                    isNumber && target.value !== ""
                        ? Number(target.value)
                        : target.value,
                )
            }
        />
    );
};
