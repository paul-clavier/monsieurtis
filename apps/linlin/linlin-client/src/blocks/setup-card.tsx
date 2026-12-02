import type { SetupWithTagsAndPhotosAndSubSetupsAndParentSetupsAndBlocks } from "@/api/setups";
import { useI18n } from "@/i18n/i18n";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@monsieurtis/ui/components/card";
import { Link } from "@tanstack/react-router";
import { CheckIcon } from "lucide-react";
import { PhotoFrame } from "./components/photo-frame";
import { SetupMeta } from "./components/setup-meta";
import { TagChips } from "./components/tag-chips";
import { PrivateTag } from "./components/visibility-badge";

interface SetupCardProps {
    setup: SetupWithTagsAndPhotosAndSubSetupsAndParentSetupsAndBlocks;
    /** Pick mode: the card toggles a selection instead of opening the setup. */
    selection?: { selected: boolean; onToggle: () => void };
}

export const SetupCard = ({ setup, selection }: SetupCardProps) => {
    const cover = setup.photos[0];
    const isRoot = setup.parentSetups.length === 0;
    const { t } = useI18n();
    const summary = setup.blocks.find((block) => block.kind === "text")?.body;

    const card = (
        <Card className="setup-tile h-full">
            <PhotoFrame
                photo={cover}
                isPrivate={!setup.isPublic}
                alt={setup.label}
            >
                {!setup.isPublic && <PrivateTag />}
                {isRoot && (
                    <span className="root-tag" title={t.card.rootTitle}>
                        {t.card.root}
                    </span>
                )}
                {selection && (
                    <span className="pick-check" aria-hidden>
                        <CheckIcon />
                    </span>
                )}
            </PhotoFrame>
            <CardHeader>
                <CardTitle>{setup.label}</CardTitle>
                {summary && (
                    <CardDescription className="line-clamp-2">
                        {summary}
                    </CardDescription>
                )}
            </CardHeader>
            <CardContent className="mt-auto">
                <SetupMeta
                    setup={setup}
                    componentCount={setup.subSetups.length}
                />
            </CardContent>
            {setup.tags.length > 0 && (
                <CardContent>
                    <TagChips tags={setup.tags} />
                </CardContent>
            )}
        </Card>
    );

    if (selection) {
        return (
            <button
                type="button"
                className="setup-card-link setup-card-pick"
                aria-pressed={selection.selected}
                onClick={selection.onToggle}
            >
                {card}
            </button>
        );
    }

    return (
        <Link
            to="/setups/$setupId"
            params={{ setupId: setup.id }}
            className="setup-card-link"
        >
            {card}
        </Link>
    );
};
