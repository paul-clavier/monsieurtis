import {
    setupListQueryOptions,
    tagsQueryOptions,
    viewsQueryOptions,
} from "@/api/setups";
import { useI18n } from "@/i18n/i18n";
import {
    keepPreviousData,
    useQuery,
    useSuspenseQuery,
} from "@tanstack/react-query";
import { LockIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { SetupCard } from "./setup-card";
import { SetupFilters } from "./setup-filters";
import type { FilterState } from "./setup-views";

interface SetupCatalogPickerProps {
    id?: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
    value: string[];
    onChange: (value: string[]) => void;
}

const NO_FILTERS: FilterState = {
    q: null,
    tagNames: [],
    match: "any",
    scope: "all",
};

/**
 * Pick setups by browsing the catalog as on the index: same search, tag
 * chips, scope and views, public and private setups together. Cards toggle
 * the selection, which shows above the catalog whatever the filters.
 */
export const SetupCatalogPicker = ({
    id,
    value,
    onChange,
    ...aria
}: SetupCatalogPickerProps) => {
    const { t } = useI18n();
    const [filters, setFilters] = useState<FilterState>(NO_FILTERS);
    const { data: tags } = useSuspenseQuery(tagsQueryOptions());
    const { data: views } = useSuspenseQuery(viewsQueryOptions());
    // The whole catalog names the picked setups the filters may hide.
    const { data: catalog } = useSuspenseQuery(setupListQueryOptions({}));
    const { data: setups = catalog, isPlaceholderData } = useQuery({
        ...setupListQueryOptions({
            q: filters.q ?? undefined,
            tags: filters.tagNames,
            match: filters.match,
            scope: filters.scope,
        }),
        placeholderData: keepPreviousData,
    });

    const byId = new Map(catalog.map((setup) => [setup.id, setup]));
    const selected = value.flatMap((setupId) => byId.get(setupId) ?? []);
    const toggle = (setupId: string) =>
        onChange(
            value.includes(setupId)
                ? value.filter((other) => other !== setupId)
                : [...value, setupId],
        );

    return (
        <div id={id} className="flex flex-col gap-4" {...aria}>
            <div className="pick-tray" aria-live="polite">
                {selected.length === 0 ? (
                    <span className="text-sm text-muted-foreground">
                        {t.commis.noneSelected}
                    </span>
                ) : (
                    selected.map((setup) => (
                        <span key={setup.id} className="pick-chip">
                            {!setup.isPublic && (
                                <LockIcon aria-label={t.common.private} />
                            )}
                            {setup.label}
                            <button
                                type="button"
                                aria-label={t.commis.unselect(setup.label)}
                                onClick={() => toggle(setup.id)}
                            >
                                <XIcon />
                            </button>
                        </span>
                    ))
                )}
            </div>
            <SetupFilters
                tags={tags}
                views={views}
                value={filters}
                onChange={setFilters}
            />
            <p className="eyebrow">{t.setups.count(setups.length)}</p>
            {setups.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                    {t.setups.nothingMatches}
                </p>
            ) : (
                <div
                    className="setup-grid pick-grid"
                    data-stale={isPlaceholderData || undefined}
                >
                    {setups.map((setup) => (
                        <SetupCard
                            key={setup.id}
                            setup={setup}
                            selection={{
                                selected: value.includes(setup.id),
                                onToggle: () => toggle(setup.id),
                            }}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};
