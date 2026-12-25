import { act, useApi } from "#/api";
import { ArtefactFrame, DownloadArtefact } from "#/blocks/artefact-frame";
import { Composer } from "#/blocks/composer";
import { ConversationView } from "#/blocks/conversation-view";
import { EnvironmentPanel } from "#/blocks/environment-panel";
import { PanelToggles } from "#/blocks/panel";
import { RemoteMark } from "#/blocks/place";
import { useConversation } from "#/hooks/use-conversation";
import { usePanels } from "#/hooks/use-panels";
import { PageHeader } from "#/layouts/page";
import { SessionLayout } from "#/layouts/session-layout";
import { shortPath } from "#/utils/format";
import { Button } from "@monsieurtis/ui/components/button";
import { cn } from "@monsieurtis/ui/lib/utils";
import { FolderIcon, StarIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";

export const SessionPage = ({ id }: { id: string }) => {
    const { data: sessions } = useApi("listSessions");
    const { data: artefacts = [] } = useApi("listArtefacts");
    const { data: state } = useApi("getState");
    const session = sessions?.find((s) => s.id === id);
    const conversation = useConversation(id);
    const [artefactId, setArtefactId] = useState<string | null>(null);
    const artefact = artefacts.find((a) => a.id === artefactId);
    const { panels, toggle } = usePanels(id, session?.remote === true);

    // Reading it is what marks it as read.
    const unread = session?.unread;
    useEffect(() => {
        const markRead = () => {
            if (unread && document.hasFocus())
                void act("updateSession", id, { unread: false });
        };
        markRead();
        window.addEventListener("focus", markRead);
        return () => window.removeEventListener("focus", markRead);
    }, [id, unread]);

    if (!sessions) return null;
    if (!session) return <PageHeader title="Deleted session" />;

    return (
        <div className="@container/session relative flex h-full min-h-0">
            <SessionLayout
                panels={panels}
                sessionId={id}
                remote={session.remote === true}
                onClose={toggle}
            >
                <div className="flex h-full min-w-0 flex-1 flex-col">
                    <PageHeader title={session.title} divided>
                        {session.remote && <RemoteMark />}
                        {session.folder && (
                            <span className="flex max-w-56 min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                                <FolderIcon className="size-3.5 shrink-0" />
                                <span className="truncate">
                                    {shortPath(
                                        session.folder,
                                        state?.home ?? "",
                                    )}
                                </span>
                            </span>
                        )}
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-pressed={session.favorite}
                            aria-label="Favorite"
                            onClick={() =>
                                void act("updateSession", id, {
                                    favorite: !session.favorite,
                                })
                            }
                        >
                            <StarIcon
                                className={cn(
                                    session.favorite && "fill-current",
                                )}
                            />
                        </Button>
                        <PanelToggles panels={panels} onToggle={toggle} />
                    </PageHeader>
                    <ConversationView
                        conversation={conversation}
                        running={session.status === "running"}
                        className="mx-auto max-w-3xl px-6 pt-8 pb-10"
                        onOpenArtefact={setArtefactId}
                    />
                    <div className="mx-auto w-full max-w-3xl px-6 pb-4">
                        <Composer session={session} />
                    </div>
                </div>
            </SessionLayout>
            {panels.environment && !artefact && (
                <EnvironmentPanel
                    session={session}
                    conversation={conversation}
                    onOpenArtefact={setArtefactId}
                    onClose={() => toggle("environment")}
                />
            )}
            {artefact && (
                <aside className="absolute inset-0 z-10 flex flex-col bg-background @3xl/session:static @3xl/session:w-1/2 @3xl/session:border-l">
                    <header className="drag flex h-12 shrink-0 items-center gap-2 border-b px-3">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                            {artefact.title}
                        </span>
                        <DownloadArtefact artefact={artefact} />
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Close"
                            onClick={() => setArtefactId(null)}
                        >
                            <XIcon />
                        </Button>
                    </header>
                    <ArtefactFrame
                        key={`${artefact.id}-${artefact.updatedAt}`}
                        artefact={artefact}
                    />
                </aside>
            )}
        </div>
    );
};
