import type { Direction } from "@/utils/sort";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";

interface SortHeaderProps {
    label: string;
    /** Null: the table is sorted by another column. */
    direction: Direction | null;
    isNumber?: boolean;
    className?: string;
    onSort: () => void;
}

const ARIA = { asc: "ascending", desc: "descending" } as const;

/** A column's title, that sorts the table by it. */
export const SortHeader = ({
    label,
    direction,
    isNumber = false,
    className = "",
    onSort,
}: SortHeaderProps) => {
    const Icon = direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
    return (
        <th
            aria-sort={direction ? ARIA[direction] : undefined}
            className={`font-normal ${isNumber ? "text-right" : "text-left"} ${className}`}
        >
            <button
                type="button"
                className={`group inline-flex cursor-pointer items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${isNumber ? "flex-row-reverse" : ""} ${direction ? "text-foreground" : ""}`}
                onClick={onSort}
            >
                {label}
                <Icon
                    aria-hidden
                    className={`size-3 ${direction ? "" : "opacity-0 group-hover:opacity-40"}`}
                />
            </button>
        </th>
    );
};
