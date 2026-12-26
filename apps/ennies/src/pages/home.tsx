import { Input } from "@monsieurtis/ui/components/input";
import { GitPullRequestIcon, SearchIcon, VoteIcon } from "lucide-react";
import { useState } from "react";
import { day } from "../blocks/components/format.ts";
import { Link } from "../blocks/components/link.tsx";
import { PersonAvatar } from "../blocks/components/person.tsx";
import { StatusBadge } from "../blocks/components/status.tsx";
import type { DossierSummary } from "../domain/dossier.entity.ts";
import { useData } from "../hooks/use-data.ts";

export const Home = () => {
    const loaded = useData<DossierSummary[]>("index");
    const [search, setSearch] = useState("");
    const dossiers = loaded && "data" in loaded ? loaded.data : [];
    const words = search.toLowerCase();
    const shown = dossiers.filter((d) =>
        [d.title, ...d.authors.map((a) => a.name)]
            .join(" ")
            .toLowerCase()
            .includes(words),
    );
    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6">
            <div className="flex flex-wrap items-center gap-4">
                <h1 className="text-2xl font-semibold tracking-tight">
                    Propositions de loi
                </h1>
                <div className="relative w-full sm:ml-auto sm:w-72">
                    <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label="Rechercher"
                        placeholder="Titre ou auteur"
                        className="pl-8"
                    />
                </div>
            </div>
            {loaded && "error" in loaded && (
                <p className="text-sm text-removed">{loaded.error}</p>
            )}
            <ul className="divide-y rounded-md border">
                {shown.map((d) => (
                    <li key={d.id}>
                        <Link
                            to={`/${d.id}`}
                            className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 hover:bg-accent/60"
                        >
                            <span className="min-w-0 flex-1 basis-80 space-y-1">
                                <span className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-primary">
                                        {d.title}
                                    </span>
                                    <StatusBadge status={d.status} />
                                </span>
                                {d.lastStep && (
                                    <span className="block text-sm text-muted-foreground">
                                        {d.lastStep.stage === d.lastStep.label
                                            ? d.lastStep.label
                                            : `${d.lastStep.stage} · ${d.lastStep.label}`}
                                        , {day(d.lastStep.date)}
                                    </span>
                                )}
                            </span>
                            <span className="flex items-center gap-2 text-sm">
                                <span className="flex -space-x-1.5">
                                    {d.authors.map((a) => (
                                        <PersonAvatar key={a.id} person={a} />
                                    ))}
                                </span>
                                {d.authors[0]?.name}
                                {d.authors.length > 1 &&
                                    ` +${d.authors.length - 1}`}
                            </span>
                            <span className="flex gap-4 text-sm text-muted-foreground tabular-nums">
                                <span
                                    className="flex items-center gap-1.5"
                                    title="Amendements"
                                >
                                    <GitPullRequestIcon className="size-4" />
                                    {d.amendmentCount}
                                </span>
                                <span
                                    className="flex items-center gap-1.5"
                                    title="Scrutins"
                                >
                                    <VoteIcon className="size-4" />
                                    {d.voteCount}
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
                {loaded && !shown.length && (
                    <li className="py-10 text-center text-sm text-muted-foreground">
                        Aucun résultat
                    </li>
                )}
            </ul>
        </main>
    );
};
