import type { RecordsSearch } from "@/utils/records";
import {
    describeHolder,
    formatRecord,
    nameOf,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    RecordTag,
    TennisRecordWithHolders,
} from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { ChevronRightIcon } from "lucide-react";
import { Fragment, useState } from "react";

interface RecordsTableProps {
    records: TennisRecordWithHolders[];
    tags: NonNullable<RecordsSearch["tags"]>;
    onTag: (tag: RecordTag) => void;
}

/** A line for each record, and its ten best under it. */
export const RecordsTable = ({ records, tags, onTag }: RecordsTableProps) => {
    const [openId, setOpenId] = useState<string | null>(null);
    return (
        <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                    <th className="py-2 pr-4 font-normal">Record</th>
                    <th className="pr-4 text-right font-normal">Best</th>
                    <th className="hidden pr-4 font-normal sm:table-cell">
                        Held by
                    </th>
                    <th className="hidden pr-4 font-normal md:table-cell">
                        When
                    </th>
                    <th className="hidden font-normal lg:table-cell">Tags</th>
                </tr>
            </thead>
            <tbody>
                {records.map((record) => {
                    const { id, title, unit, holders } = record;
                    const best = holders[0]!;
                    const equals = holders.filter(({ rank }) => rank === 1);
                    const isOpen = openId === id;
                    const toggle = () => setOpenId(isOpen ? null : id);
                    return (
                        <Fragment key={id}>
                            <tr
                                className="cursor-pointer border-b border-border/60 hover:bg-muted/50"
                                onClick={toggle}
                            >
                                <td className="py-2 pr-4">
                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        className="flex cursor-pointer items-center gap-1.5 text-left"
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            toggle();
                                        }}
                                    >
                                        <ChevronRightIcon
                                            className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`}
                                        />
                                        <span>
                                            {title}
                                            <span className="block text-xs text-muted-foreground sm:hidden">
                                                {equals
                                                    .map(({ player }) =>
                                                        nameOf(player),
                                                    )
                                                    .join(", ")}
                                            </span>
                                        </span>
                                    </button>
                                </td>
                                <td className="pr-4 text-right font-medium whitespace-nowrap tabular-nums">
                                    {formatRecord(best.value, unit)}
                                </td>
                                <td className="hidden pr-4 sm:table-cell">
                                    {equals
                                        .map(({ player }) => nameOf(player))
                                        .join(", ")}
                                    {best.isOngoing && <Ongoing />}
                                </td>
                                <td className="hidden pr-4 text-muted-foreground md:table-cell">
                                    {equals.length === 1 &&
                                        describeHolder(best)}
                                </td>
                                <td className="hidden lg:table-cell">
                                    <span className="flex flex-wrap gap-x-2">
                                        {record.tags.map((tag) => (
                                            <button
                                                key={tag}
                                                type="button"
                                                aria-pressed={tags.includes(
                                                    tag,
                                                )}
                                                className="cursor-pointer text-xs text-muted-foreground hover:text-foreground hover:underline"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    onTag(tag);
                                                }}
                                            >
                                                {tag}
                                            </button>
                                        ))}
                                    </span>
                                </td>
                            </tr>
                            {isOpen && (
                                <tr className="border-b">
                                    <td colSpan={5} className="pb-4 pl-5">
                                        <Holders record={record} />
                                    </td>
                                </tr>
                            )}
                        </Fragment>
                    );
                })}
            </tbody>
        </table>
    );
};

const Ongoing = () => (
    <span className="ml-2 rounded-full border px-1.5 py-0.5 text-[11px] text-muted-foreground">
        still going
    </span>
);

const Holders = ({ record }: { record: TennisRecordWithHolders }) => {
    const { holders, note, unit } = record;
    const hasOpponent = holders.some(({ opponent }) => opponent);
    return (
        <>
            {note && (
                <p className="py-2 text-xs text-muted-foreground">{note}.</p>
            )}
            <table className="w-full max-w-3xl text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                        <th className="w-8 py-1 font-normal">#</th>
                        <th className="pr-4 font-normal">Player</th>
                        <th className="pr-4 text-right font-normal">Best</th>
                        {hasOpponent && (
                            <th className="hidden pr-4 font-normal sm:table-cell">
                                Against
                            </th>
                        )}
                        <th className="font-normal">When</th>
                    </tr>
                </thead>
                <tbody>
                    {holders.map((holder, i) => (
                        <tr key={i} className="border-t border-border/60">
                            <td className="py-1.5 text-muted-foreground tabular-nums">
                                {holder.rank}
                            </td>
                            <td className="pr-4">
                                {nameOf(holder.player)}{" "}
                                <span className="text-xs text-muted-foreground">
                                    {holder.player.country}
                                </span>
                                {holder.isOngoing && <Ongoing />}
                            </td>
                            <td className="pr-4 text-right whitespace-nowrap tabular-nums">
                                {formatRecord(holder.value, unit)}
                            </td>
                            {hasOpponent && (
                                <td className="hidden pr-4 sm:table-cell">
                                    {holder.opponent && nameOf(holder.opponent)}
                                </td>
                            )}
                            <td className="text-muted-foreground">
                                {describeHolder(holder)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </>
    );
};
