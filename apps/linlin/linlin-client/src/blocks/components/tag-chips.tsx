import { useI18n } from "@/i18n/i18n";
import { groupTagsByCategory, OTHER_CATEGORY } from "@/utils/tags";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { cn } from "@monsieurtis/ui/lib/utils";
import { Link } from "@tanstack/react-router";

interface TagChipsProps {
    tags: Tag[];
    /** Each chip links to the index filtered by its tag. */
    linked?: boolean;
    className?: string;
}

/** Tags as small chips, ordered by category; the category is the tooltip. */
export const TagChips = ({ tags, linked, className }: TagChipsProps) => {
    const { t } = useI18n();
    const categoryLabel = (category: string) =>
        category === OTHER_CATEGORY ? t.common.other : category;

    return (
        <ul className={cn("tag-chips", className)}>
            {groupTagsByCategory(tags).flatMap((group) =>
                group.tags.map((tag) => (
                    <li key={tag.name}>
                        {linked ? (
                            <Link
                                to="/"
                                search={{ tags: [tag.name] }}
                                className="tag-chip"
                                title={categoryLabel(group.category)}
                            >
                                {tag.name}
                            </Link>
                        ) : (
                            <span
                                className="tag-chip"
                                title={categoryLabel(group.category)}
                            >
                                {tag.name}
                            </span>
                        )}
                    </li>
                )),
            )}
        </ul>
    );
};
