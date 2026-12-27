import { recordsQuery } from "@/api/records";
import { Message } from "@/blocks/components/message";
import { RecordsTable } from "@/blocks/records-table";
import { usePageMeta } from "@/hooks/use-page-meta";
import type { RecordsSearch } from "@/utils/records";
import { findRecords, usefulTags } from "@/utils/records";
import { RECORDS_META } from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import type { RecordTag } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { RECORD_TAGS } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { Button } from "@monsieurtis/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

const route = getRouteApi("/records");

export const RecordsPage = () => {
    usePageMeta(RECORDS_META);
    const search = route.useSearch();
    const navigate = route.useNavigate();
    const { data, error, refetch } = useQuery(recordsQuery);
    const { tags = [] } = search;
    const change = (changes: Partial<RecordsSearch>) =>
        void navigate({
            search: (current) => {
                const next = { ...current, ...changes };
                if (!next.tags?.length) next.tags = undefined;
                return next;
            },
            replace: true,
            resetScroll: false,
        });
    const toggleTag = (tag: RecordTag) =>
        change({
            tags: tags.includes(tag)
                ? tags.filter((other) => other !== tag)
                : [...tags, tag],
        });

    if (error) {
        return (
            <Message title="The records didn't load" detail={error.message}>
                <Button onClick={() => void refetch()}>Try again</Button>
            </Message>
        );
    }
    const found = data && findRecords(data, search);
    const useful = found && usefulTags(found);
    return (
        <div className="flex flex-col gap-5 pt-4">
            <div>
                <h1 className="text-2xl font-semibold">Records</h1>
                <p className="text-sm text-muted-foreground">
                    Main draws of the ATP Tour, the Grand Slams and team events,
                    since 2000: what was won before isn't counted.
                </p>
            </div>
            <div className="flex flex-wrap items-start gap-3">
                <div
                    role="group"
                    aria-label="Tags"
                    className="flex flex-1 basis-96 flex-wrap gap-1.5"
                >
                    <button
                        type="button"
                        className="chip"
                        aria-pressed={tags.length === 0}
                        onClick={() => change({ tags: undefined })}
                    >
                        All
                    </button>
                    {RECORD_TAGS.map((tag) => {
                        const isChosen = tags.includes(tag);
                        return (
                            <button
                                key={tag}
                                type="button"
                                className="chip disabled:cursor-default disabled:opacity-40"
                                aria-pressed={isChosen}
                                disabled={!isChosen && !useful?.has(tag)}
                                onClick={() => toggleTag(tag)}
                            >
                                {tag}
                            </button>
                        );
                    })}
                </div>
                <input
                    type="search"
                    aria-label="Find a record or a player"
                    placeholder="Find a record or a player"
                    className="field w-full sm:w-56"
                    value={search.search ?? ""}
                    onChange={({ target }) =>
                        change({ search: target.value || undefined })
                    }
                />
            </div>
            {!found ? (
                <Message title="Loading…" />
            ) : found.length === 0 ? (
                <Message
                    title="No record found"
                    detail="No record has all of these tags and this name."
                />
            ) : (
                <RecordsTable records={found} tags={tags} onTag={toggleTag} />
            )}
        </div>
    );
};
