import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@monsieurtis/ui/components/tabs";
import type { LucideIcon } from "lucide-react";
import {
    ChevronRightIcon,
    ExternalLinkIcon,
    FileDiffIcon,
    GitCommitVerticalIcon,
    GitPullRequestIcon,
    UsersIcon,
    VoteIcon,
} from "lucide-react";
import { AmendmentsTab } from "../blocks/amendments-tab.tsx";
import { ChangesTab, WITHOUT } from "../blocks/changes-tab.tsx";
import { Link } from "../blocks/components/link.tsx";
import { PersonLine } from "../blocks/components/person.tsx";
import { StatusBadge } from "../blocks/components/status.tsx";
import { PathTab } from "../blocks/path-tab.tsx";
import { PeopleTab } from "../blocks/people-tab.tsx";
import { Progress } from "../blocks/progress.tsx";
import { VotesTab } from "../blocks/votes-tab.tsx";
import type { Dossier } from "../domain/dossier.entity.ts";
import { useAmendments } from "../hooks/use-amendments.ts";
import { useData } from "../hooks/use-data.ts";
import { useLocation, useSetSearch } from "../hooks/use-search-state.ts";

const Tab = ({
    value,
    icon: Icon,
    label,
    count,
}: {
    value: string;
    icon: LucideIcon;
    label: string;
    count?: number;
}) => (
    <TabsTrigger
        value={value}
        className="flex-none px-3 data-[state=active]:after:bg-primary"
    >
        <Icon />
        {label}
        {count !== undefined && (
            <span className="rounded-full bg-accent px-1.5 text-xs text-muted-foreground tabular-nums">
                {count}
            </span>
        )}
    </TabsTrigger>
);

const Loaded = ({ dossier }: { dossier: Dossier }) => {
    const { searchParams } = useLocation();
    const setParams = useSetSearch();
    const amendments = useAmendments(dossier);
    // Some bills are announced before their text is published.
    const hasText = dossier.versions.length > 0;
    const open = (
        tab: string | null,
        changes: Record<string, string | null> = {},
    ) => setParams({ onglet: tab, ...changes });
    const authors = dossier.authorIds.flatMap(
        (id) => dossier.people.find((p) => p.id === id) ?? [],
    );
    return (
        <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
            <nav
                aria-label="Fil d’Ariane"
                className="flex items-center gap-1 text-sm text-muted-foreground"
            >
                <Link to="/" className="hover:text-foreground hover:underline">
                    Textes de loi
                </Link>
                <ChevronRightIcon className="size-3.5" />
                <span>
                    {dossier.kind}
                    {dossier.versions[0] && ` n° ${dossier.versions[0].number}`}
                </span>
            </nav>
            <div className="mt-2 mb-5 space-y-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <h1 className="text-2xl font-semibold tracking-tight text-balance">
                        {dossier.title}
                    </h1>
                    <StatusBadge status={dossier.status} />
                    <a
                        href={dossier.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground sm:ml-auto"
                    >
                        <ExternalLinkIcon className="size-4" />
                        Dossier officiel
                    </a>
                </div>
                <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                    <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                        {authors.map((p) => (
                            <PersonLine
                                key={p.id}
                                person={p}
                                group={dossier.groups.find(
                                    (g) => g.id === p.groupId,
                                )}
                            />
                        ))}
                    </div>
                    <Progress dossier={dossier} />
                </div>
            </div>
            <Tabs
                value={searchParams.get("onglet") ?? "modifications"}
                onValueChange={(tab) =>
                    open(tab === "modifications" ? null : tab)
                }
                className="gap-5"
            >
                <div className="-mx-4 overflow-x-auto border-b px-4 pb-1 sm:-mx-6 sm:px-6">
                    <TabsList variant="line">
                        <Tab
                            value="modifications"
                            icon={FileDiffIcon}
                            label="Modifications"
                        />
                        <Tab
                            value="amendements"
                            icon={GitPullRequestIcon}
                            label="Amendements"
                            count={dossier.amendmentCount}
                        />
                        <Tab
                            value="parcours"
                            icon={GitCommitVerticalIcon}
                            label="Parcours"
                        />
                        <Tab
                            value="votes"
                            icon={VoteIcon}
                            label="Votes"
                            count={dossier.votes.length}
                        />
                        <Tab
                            value="personnes"
                            icon={UsersIcon}
                            label="Parlementaires"
                            count={dossier.people.length}
                        />
                    </TabsList>
                </div>
                <TabsContent value="modifications">
                    {hasText ? (
                        <ChangesTab
                            dossier={dossier}
                            amendments={amendments}
                            params={searchParams}
                            setParams={setParams}
                        />
                    ) : (
                        <p className="rounded-md border py-10 text-center text-sm text-muted-foreground">
                            Texte non publié
                        </p>
                    )}
                </TabsContent>
                <TabsContent value="amendements">
                    <AmendmentsTab
                        dossier={dossier}
                        amendments={amendments}
                        authorId={searchParams.get("auteur")}
                        onAuthor={(auteur) => setParams({ auteur })}
                        onCompare={(a) =>
                            open(null, {
                                version: a.versionId,
                                amendements: a.id,
                                depuis: WITHOUT,
                                objet: null,
                            })
                        }
                    />
                </TabsContent>
                <TabsContent value="parcours">
                    <PathTab
                        dossier={dossier}
                        onVersion={(version) =>
                            open(null, {
                                version,
                                amendements: null,
                                depuis: null,
                            })
                        }
                    />
                </TabsContent>
                <TabsContent value="votes">
                    <VotesTab dossier={dossier} />
                </TabsContent>
                <TabsContent value="personnes">
                    <PeopleTab
                        dossier={dossier}
                        amendments={amendments}
                        onAuthor={(auteur) => open("amendements", { auteur })}
                    />
                </TabsContent>
            </Tabs>
        </main>
    );
};

export const DossierPage = ({ id }: { id: string }) => {
    const loaded = useData<Dossier>(`${id}/bill`);
    if (!loaded) return null;
    if ("error" in loaded)
        return (
            <main className="mx-auto max-w-7xl px-4 py-16 text-center text-muted-foreground">
                {loaded.error}
            </main>
        );
    return <Loaded dossier={loaded.data} />;
};
