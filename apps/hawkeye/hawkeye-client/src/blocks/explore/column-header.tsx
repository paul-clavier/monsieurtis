import type { ExploreSearch, ExploreView } from "@/utils/explore-search";
import type { Summary } from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    columnOf,
    SUMMARIES,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@monsieurtis/ui/components/dropdown-menu";
import {
    ArrowDownIcon,
    ArrowUpIcon,
    EyeOffIcon,
    GroupIcon,
} from "lucide-react";
import type { PointerEvent } from "react";

const SUMMARY_LABELS: Record<Summary, string> = {
    avg: "Average",
    sum: "Sum",
    min: "Lowest",
    max: "Highest",
};
const NARROWEST = 60;

interface ColumnHeaderProps {
    name: string;
    view: ExploreView;
    width: number;
    onChange: (change: Partial<ExploreSearch>) => void;
    onResize: (width: number) => void;
}

export const ColumnHeader = ({
    name,
    view,
    width,
    onChange,
    onResize,
}: ColumnHeaderProps) => {
    const { id, columns, groups, sort, summaries } = view;
    const { label, type } = columnOf(id, name)!;
    const isNumber = type === "number";
    const isSorted = sort?.column === name;
    const isGrouped = groups.length > 0;
    const Arrow = sort?.isDescending ? ArrowDownIcon : ArrowUpIcon;
    const sortBy = (isDescending: boolean) =>
        onChange({ sort: { column: name, isDescending } });
    const [up, down] = isNumber
        ? ["Lowest first", "Highest first"]
        : type === "date"
          ? ["Oldest first", "Newest first"]
          : ["A to Z", "Z to A"];

    const resize = (event: PointerEvent<HTMLSpanElement>) => {
        event.preventDefault();
        const start = event.clientX;
        const { currentTarget } = event;
        currentTarget.setPointerCapture(event.pointerId);
        currentTarget.onpointermove = ({ clientX }) =>
            onResize(Math.max(NARROWEST, width + clientX - start));
        currentTarget.onpointerup = () => (currentTarget.onpointermove = null);
    };
    return (
        <th
            scope="col"
            aria-sort={
                isSorted
                    ? sort.isDescending
                        ? "descending"
                        : "ascending"
                    : undefined
            }
            className="relative border-r border-b bg-muted p-0 font-normal"
        >
            <DropdownMenu>
                <DropdownMenuTrigger
                    className={`flex h-8 w-full cursor-pointer items-center gap-1 px-2 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset ${isNumber ? "flex-row-reverse text-right" : "text-left"}`}
                >
                    <span className="truncate">{label}</span>
                    {isSorted && <Arrow className="size-3 shrink-0" />}
                    {isGrouped && isNumber && (
                        <span className="mr-auto text-[10px] text-muted-foreground">
                            {summaries[name]}
                        </span>
                    )}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={() => sortBy(false)}>
                        <ArrowUpIcon /> {up}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => sortBy(true)}>
                        <ArrowDownIcon /> {down}
                    </DropdownMenuItem>
                    {isSorted && (
                        <DropdownMenuItem
                            inset
                            onSelect={() => onChange({ sort: undefined })}
                        >
                            Don't sort
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onSelect={() =>
                            onChange({ groups: [name], sort: undefined })
                        }
                    >
                        <GroupIcon /> Group by this
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        disabled={columns.length === 1}
                        onSelect={() =>
                            onChange({
                                columns: columns.filter((c) => c !== name),
                            })
                        }
                    >
                        <EyeOffIcon /> Hide
                    </DropdownMenuItem>
                    {isGrouped && isNumber && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                For each group
                            </DropdownMenuLabel>
                            <DropdownMenuRadioGroup
                                value={summaries[name]}
                                onValueChange={(summary) =>
                                    onChange({
                                        summaries: {
                                            ...summaries,
                                            [name]: summary as Summary,
                                        },
                                    })
                                }
                            >
                                {SUMMARIES.map((summary) => (
                                    <DropdownMenuRadioItem
                                        key={summary}
                                        value={summary}
                                    >
                                        {SUMMARY_LABELS[summary]}
                                    </DropdownMenuRadioItem>
                                ))}
                            </DropdownMenuRadioGroup>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            <span
                aria-hidden
                className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none"
                onPointerDown={resize}
            />
        </th>
    );
};
