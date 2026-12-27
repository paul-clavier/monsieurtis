import { optionLabel } from "@/utils/cells";
import type { ExploreSearch, ExploreView } from "@/utils/explore-search";
import { MOST_GROUPS } from "@/utils/explore-search";
import { columnsOf } from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type { DatasetFilter } from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@monsieurtis/ui/components/popover";
import type { LucideIcon } from "lucide-react";
import { Columns3Icon, GroupIcon, ListFilterIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback } from "react";
import { FilterMenu, OPERATOR_LABELS } from "./filter-menu";

interface ExploreToolbarProps {
    view: ExploreView;
    onChange: (change: Partial<ExploreSearch>) => void;
}

export const ExploreToolbar = ({ view, onChange }: ExploreToolbarProps) => {
    const { id, columns, filters, groups } = view;
    const all = columnsOf(id);
    const setFilters = useCallback(
        (next: DatasetFilter[]) => onChange({ filters: next }),
        [onChange],
    );
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <Menu icon={ListFilterIcon} label="Filter" count={filters.length}>
                <FilterMenu
                    // Those removed from the bar are gone from here too.
                    key={id}
                    id={id}
                    filters={filters}
                    onChange={setFilters}
                />
            </Menu>
            <Menu icon={GroupIcon} label="Group" count={groups.length}>
                <GroupMenu view={view} onChange={onChange} />
            </Menu>
            <Menu
                icon={Columns3Icon}
                label="Columns"
                count={0}
                className="w-56"
            >
                <ul className="flex max-h-80 flex-col overflow-y-auto text-sm">
                    {Object.entries(all).map(([name, { label }]) => {
                        const isShown = columns.includes(name);
                        return (
                            <li key={name}>
                                <label className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-muted">
                                    <input
                                        type="checkbox"
                                        checked={isShown}
                                        disabled={
                                            groups.includes(name) ||
                                            (isShown && columns.length === 1)
                                        }
                                        onChange={() =>
                                            onChange({
                                                columns: isShown
                                                    ? columns.filter(
                                                          (c) => c !== name,
                                                      )
                                                    : [...columns, name],
                                            })
                                        }
                                    />
                                    {label}
                                </label>
                            </li>
                        );
                    })}
                </ul>
            </Menu>
            {filters.map((filter, i) => (
                <button
                    key={i}
                    type="button"
                    className="chip max-w-72 !text-foreground"
                    title="Remove this filter"
                    onClick={() =>
                        onChange({
                            filters: filters.filter((f) => f !== filter),
                        })
                    }
                >
                    <span className="truncate">
                        {all[filter.column]!.label}{" "}
                        <span className="text-muted-foreground">
                            {OPERATOR_LABELS[filter.operator]}
                        </span>{" "}
                        {describeValue(filter)}
                    </span>
                    <XIcon className="size-3 shrink-0" />
                </button>
            ))}
        </div>
    );
};

function describeValue({ operator, value }: DatasetFilter): string {
    if (operator === "isEmpty" || operator === "isNotEmpty") return "";
    if (Array.isArray(value)) return value.map(optionLabel).join(", ");
    if (typeof value === "boolean") return value ? "yes" : "no";
    return String(value);
}

interface MenuProps {
    icon: LucideIcon;
    label: string;
    count: number;
    className?: string;
    children: ReactNode;
}

const Menu = ({
    icon: Icon,
    label,
    count,
    className = "w-[min(32rem,calc(100vw-2rem))]",
    children,
}: MenuProps) => (
    <Popover>
        <PopoverTrigger asChild>
            <Button size="sm" variant="ghost">
                <Icon />
                {label}
                {count > 0 && (
                    <span className="rounded-full bg-secondary px-1.5 text-xs tabular-nums">
                        {count}
                    </span>
                )}
            </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className={`p-3 ${className}`}>
            {children}
        </PopoverContent>
    </Popover>
);

const GroupMenu = ({ view, onChange }: ExploreToolbarProps) => {
    const { id, groups, sort } = view;
    const columns = columnsOf(id);
    const isByName = !!sort && groups.includes(sort.column);
    // One more than there are, to add one.
    const places = Math.min(groups.length + 1, MOST_GROUPS);
    return (
        <div className="flex flex-col gap-2 text-sm">
            {Array.from({ length: places }, (_, i) => (
                <label key={i} className="flex items-center gap-2">
                    <span className="w-16 text-muted-foreground">
                        {i === 0 ? "Group by" : "then by"}
                    </span>
                    <select
                        className="field flex-1"
                        value={groups[i] ?? ""}
                        onChange={({ target }) =>
                            onChange({
                                groups: [
                                    ...groups.slice(0, i),
                                    target.value,
                                    ...groups.slice(i + 1),
                                ].filter(Boolean),
                            })
                        }
                    >
                        <option value="">{i === 0 ? "Nothing" : "–"}</option>
                        {Object.entries(columns)
                            .filter(
                                ([name]) =>
                                    groups[i] === name ||
                                    !groups.includes(name),
                            )
                            .map(([name, { label }]) => (
                                <option key={name} value={name}>
                                    {label}
                                </option>
                            ))}
                    </select>
                </label>
            ))}
            {groups.length > 0 && (
                <label className="flex items-center gap-2">
                    <span className="w-16 text-muted-foreground">Order</span>
                    <select
                        className="field flex-1"
                        value={!sort ? "count" : isByName ? "name" : "column"}
                        onChange={({ target }) =>
                            onChange({
                                sort:
                                    target.value === "name"
                                        ? {
                                              column: groups[0]!,
                                              isDescending: false,
                                          }
                                        : undefined,
                            })
                        }
                    >
                        <option value="count">Most rows first</option>
                        <option value="name">
                            By {columns[groups[0]!]!.label.toLowerCase()}
                        </option>
                        {sort && !isByName && (
                            <option value="column">
                                By {columns[sort.column]!.label.toLowerCase()}
                            </option>
                        )}
                    </select>
                </label>
            )}
        </div>
    );
};
