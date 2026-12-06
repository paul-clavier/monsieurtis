import type { TagMatch } from "@/api/setups";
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
import { SearchIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { CategorySection } from "./category-chip";
import { CategoryChip } from "./category-chip";
import { ScopeChip } from "./scope-chip";
import type { FilterState } from "./setup-views";
import { SetupViews } from "./setup-views";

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
    value: FilterState;
    onChange: (state: FilterState) => void;
}

/** Search, tag chips, scope and saved views over the setup catalog. */
export const SetupFilters = ({
    tags,
    views,
    value,
    onChange,
}: SetupFiltersProps) => {
    const { t } = useI18n();
    const tree = useTagTree(tags);
    const [query, setQuery] = useState(value.q ?? "");
    const debouncedQuery = useDebouncedValue(query, 300);
    const selectedTags = value.tagNames;
    const { match, scope } = value;

    useEffect(() => {
        const q = debouncedQuery.trim() || null;
        if (q === value.q) return;
        onChange({ ...value, q });
    }, [debouncedQuery]);

    useEffect(() => {
        if ((value.q ?? "") !== query.trim()) setQuery(value.q ?? "");
    }, [value.q]);

    const toggleTag = (name: string) => {
        const next = new Set(selectedTags);
        if (next.has(name)) next.delete(name);
        else next.add(name);
        onChange({ ...value, tagNames: [...next] });
    };

    const apply = (state: FilterState) => {
        setQuery(state.q ?? "");
        onChange(state);
    };

    const hasFilters = !!value.q || selectedTags.length > 0 || scope !== "all";

    return (
        <section className="filters" aria-label={t.filters.label}>
            <SetupViews views={views} current={value} onApply={apply} />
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
                    onChange={(next) => onChange({ ...value, scope: next })}
                />
                {selectedTags.length > 1 && (
                    <ToggleGroup
                        type="single"
                        size="sm"
                        variant="outline"
                        value={match}
                        onValueChange={(next) =>
                            next &&
                            onChange({ ...value, match: next as TagMatch })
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
