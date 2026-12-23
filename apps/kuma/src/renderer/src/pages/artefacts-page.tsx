import { act, useApi } from "#/api";
import { ArtefactFrame } from "#/blocks/artefact-frame";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { useNavigation } from "#/hooks/navigation";
import { Page, PageHeader } from "#/layouts/page";
import { timeAgo } from "#/utils/format";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Empty,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@monsieurtis/ui/components/empty";
import {
    Item,
    ItemActions,
    ItemContent,
    ItemGroup,
    ItemMedia,
    ItemTitle,
} from "@monsieurtis/ui/components/item";
import { ArrowLeftIcon, FileCode2Icon, Trash2Icon } from "lucide-react";
import { useState } from "react";

export const ArtefactsPage = ({ id }: { id?: string }) => {
    const { go } = useNavigation();
    const { data: artefacts = [] } = useApi("listArtefacts");
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    const open = artefacts.find((a) => a.id === id);

    if (open)
        return (
            <div className="flex h-full flex-col">
                <PageHeader title={open.title}>
                    {open.sessionId && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                go({ page: "session", id: open.sessionId! })
                            }
                        >
                            Open session
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => go({ page: "artefacts" })}
                    >
                        <ArrowLeftIcon /> Artefacts
                    </Button>
                </PageHeader>
                <ArtefactFrame
                    key={`${open.id}-${open.updatedAt}`}
                    id={open.id}
                    title={open.title}
                />
            </div>
        );

    return (
        <Page title="Artefacts">
            {artefacts.length === 0 && (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <FileCode2Icon />
                        </EmptyMedia>
                        <EmptyTitle>No artefacts yet</EmptyTitle>
                    </EmptyHeader>
                </Empty>
            )}
            <ItemGroup className="gap-2">
                {artefacts.map((artefact) => (
                    <Item key={artefact.id} variant="outline" size="sm">
                        <ItemMedia>
                            <FileCode2Icon className="size-4" />
                        </ItemMedia>
                        <ItemContent>
                            <ItemTitle>
                                <button
                                    className="hover:underline"
                                    onClick={() =>
                                        go({
                                            page: "artefacts",
                                            id: artefact.id,
                                        })
                                    }
                                >
                                    {artefact.title}
                                </button>
                            </ItemTitle>
                        </ItemContent>
                        <ItemActions>
                            <span className="text-xs text-muted-foreground">
                                {timeAgo(artefact.updatedAt)}
                            </span>
                            <Button
                                size="icon-sm"
                                variant="ghost"
                                className="text-destructive"
                                aria-label={`Delete ${artefact.title}`}
                                onClick={() =>
                                    setDeletion({
                                        title: `Delete "${artefact.title}"?`,
                                        run: () =>
                                            act("deleteArtefact", artefact.id),
                                    })
                                }
                            >
                                <Trash2Icon />
                            </Button>
                        </ItemActions>
                    </Item>
                ))}
            </ItemGroup>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </Page>
    );
};
