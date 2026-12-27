import type { Part } from "@/utils/kinds";
import { formatPoints } from "@monsieurtis/hawkeye-interfaces/domain/format";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@monsieurtis/ui/components/tooltip";

interface PointsBarProps {
    parts: Part[];
    /** Points of a bar that takes the whole width. */
    max: number;
}

/** Where the points come from. The breakdown under the row says it in full. */
export const PointsBar = ({ parts, max }: PointsBarProps) => {
    const total = parts.reduce((sum, { points }) => sum + points, 0);
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <div className="flex h-6 w-full items-center">
                    <div
                        className="flex h-3 gap-0.5 overflow-hidden rounded-r-[4px]"
                        style={{ width: `${(total / max) * 100}%` }}
                    >
                        {parts.map(({ id, color, points }) => (
                            <span
                                key={id}
                                className="min-w-px"
                                style={{ flexGrow: points, background: color }}
                            />
                        ))}
                    </div>
                </div>
            </TooltipTrigger>
            <TooltipContent className="border bg-popover text-popover-foreground shadow-md">
                <ul className="flex flex-col gap-1 py-0.5 tabular-nums">
                    {parts.map(({ id, label, color, points }) => (
                        <li key={id} className="flex items-center gap-2">
                            <span
                                className="size-2.5 rounded-[3px]"
                                style={{ background: color }}
                            />
                            <span className="flex-1 pr-4">{label}</span>
                            <span className="font-medium">
                                {formatPoints(points)}
                            </span>
                            <span className="w-8 text-right text-muted-foreground">
                                {Math.round((points / total) * 100)}%
                            </span>
                        </li>
                    ))}
                </ul>
            </TooltipContent>
        </Tooltip>
    );
};
