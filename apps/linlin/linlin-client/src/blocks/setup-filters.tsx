import type { SetupScope, TagMatch } from "@/api/setups";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useI18n } from "@/i18n/i18n";
import { flattenBranch, useTagTree } from "@/utils/tags";
import type { SetupView } from "@monsieurtis/linlin-interfaces/domain/setup-view.entity";
import type { TagTree } from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import type { TagCatalog } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupInput,
} from "@monsieurtis/ui/components/input-group";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@monsieurtis/ui/components/toggle-group";
import { getRouteApi } from "@tanstack/react-router";
import { SearchIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { CategorySection } from "./category-chip";
import { CategoryChip } from "./category-chip";
import { ScopeChip } from "./scope-chip";
import type { FilterState } from "./setup-views";
import { SetupViews } from "./setup-views";

const route = getRouteApi("/");

interface FilterChip {
    key: string;
    label: string;
    sections: CategorySection[];
}

/**
 * One chip per top-level group, one per top-level tag with tags below it
 * (itself, then its children by group), and one for the remaining tags.
 */
const filterChips = (tree: TagTree, otherLabel: string): FilterChip[] => {
    const top = tree.branch();
    const parents = top.ungrouped.filter(
        (node) =>
            node.children.groups.length > 0 ||
            node.children.ungrouped.length > 0,
    );
    const loose = top.ungrouped.filter((node) => !parents.includes(node));
    return [
        ...top.groups.map(({ group, nodes }) => ({
            key: `group:${group.id}`,
            label: group.name,
            sections: [
                {
                    key: group.id,
                    items: flattenBranch({ groups: [], ungrouped: nodes }),
                },
            ],
        })),
        ...parents.map((node) => ({
            key: `tag:${node.tag.name}`,
            label: node.tag.name,
            sections: [
                { key: node.tag.name, items: [{ tag: node.tag, depth: 0 }] },
                ...node.children.groups.map(({ group, nodes }) => ({
                    key: group.id,
                    heading: group.name,
                    items: flattenBranch({ groups: [], ungrouped: nodes }),
                })),
                ...(node.children.ungrouped.length > 0
                    ? [
                          {
                              key: "ungrouped",
                              heading:
                                  node.children.groups.length > 0
                                      ? otherLabel
                                      : undefined,
                              items: flattenBranch({
                                  groups: [],
                                  ungrouped: node.children.ungrouped,
                              }),
                          },
                      ]
                    : []),
            ],
        })),
        ...(loose.length > 0
            ? [
                  {
                      key: "other",
                      label: otherLabel,
                      sections: [
                          {
                              key: "other",
                              items: flattenBranch({
                                  groups: [],
                                  ungrouped: loose,
                              }),
                          },
                      ],
                  },
              ]
            : []),
    ];
};

interface SetupFiltersProps {
    tags: TagCatalog;
    views: SetupView[];
}

export const SetupFilters = ({ tags, views }: SetupFiltersProps) => {
    const search = route.useSearch();
    const { t } = useI18n();
    const tree = useTagTree(tags);
    const navigate = route.useNavigate();
    const [query, setQuery] = useState(search.q ?? "");
    const debouncedQuery = useDebouncedValue(query, 300);
    const selectedTags = search.tags ?? [];
    const match: TagMatch = search.match ?? "any";
    const scope: SetupScope = search.scope ?? "all";

    useEffect(() => {
        const q = debouncedQuery.trim() || undefined;
        if (q === search.q) return;
        void navigate({ search: (prev) => ({ ...prev, q }), replace: true });
    }, [debouncedQuery, navigate, search.q]);

    useEffect(() => {
        if ((search.q ?? "") !== query.trim()) setQuery(search.q ?? "");
    }, [search.q]);

    const toggleTag = (name: string) =>
        void navigate({
            search: (prev) => {
                const next = new Set(prev.tags ?? []);
                if (next.has(name)) next.delete(name);
                else next.add(name);
                return { ...prev, tags: next.size > 0 ? [...next] : undefined };
            },
            replace: true,
        });

    const apply = (state: FilterState) => {
        setQuery(state.q ?? "");
        void navigate({
            search: {
                q: state.q ?? undefined,
                tags: state.tagNames.length > 0 ? state.tagNames : undefined,
                match: state.match === "any" ? undefined : state.match,
                scope: state.scope === "all" ? undefined : state.scope,
            },
            replace: true,
        });
    };

    const current: FilterState = {
        q: search.q ?? null,
        tagNames: selectedTags,
        match,
        scope,
    };
    const hasFilters = !!search.q || selectedTags.length > 0 || scope !== "all";

    return (
        <section className="filters" aria-label={t.filters.label}>
            <SetupViews views={views} current={current} onApply={apply} />
            <InputGroup className="filters-search">
                <InputGroupAddon>
                    <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t.filters.search}
                    aria-label={t.filters.search}
                />
            </InputGroup>
            <div className="filters-chips">
                {filterChips(tree, t.common.other).map((chip) => (
                    <CategoryChip
                        key={chip.key}
                        label={chip.label}
                        sections={chip.sections}
                        selected={selectedTags}
                        onToggle={toggleTag}
                    />
                ))}
                <span className="filters-divider" />
                <ScopeChip
                    value={scope}
                    onChange={(value) =>
                        void navigate({
                            search: (prev) => ({
                                ...prev,
                                scope: value === "all" ? undefined : value,
                            }),
                            replace: true,
                        })
                    }
                />
                {selectedTags.length > 1 && (
                    <ToggleGroup
                        type="single"
                        size="sm"
                        variant="outline"
                        value={match}
                        onValueChange={(value) =>
                            value &&
                            void navigate({
                                search: (prev) => ({
                                    ...prev,
                                    match:
                                        value === "any"
                                            ? undefined
                                            : (value as TagMatch),
                                }),
                                replace: true,
                            })
                        }
                        aria-label={t.filters.matchLabel}
                    >
                        <ToggleGroupItem
                            value="any"
                            title={t.filters.anyTagTitle}
                        >
                            {t.filters.anyTag}
                        </ToggleGroupItem>
                        <ToggleGroupItem
                            value="all"
                            title={t.filters.allTagsTitle}
                        >
                            {t.filters.allTags}
                        </ToggleGroupItem>
                    </ToggleGroup>
                )}
                {hasFilters && (
                    <button
                        type="button"
                        className="filters-clear"
                        onClick={() =>
                            apply({
                                q: null,
                                tagNames: [],
                                match: "any",
                                scope: "all",
                            })
                        }
                    >
                        <XIcon />
                        {t.filters.clear}
                    </button>
                )}
            </div>
        </section>
    );
};
