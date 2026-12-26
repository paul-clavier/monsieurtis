import { Badge } from "@monsieurtis/ui/components/badge";
import { GitPullRequestIcon } from "lucide-react";
import type { Amendment, Dossier, Person } from "../domain/dossier.entity.ts";
import { GroupTag, PersonAvatar } from "./components/person.tsx";

const ROLES = { depute: "Assemblée nationale", senateur: "Sénat", autre: "" };

export const PeopleTab = ({
    dossier,
    amendments,
    onAuthor,
}: {
    dossier: Dossier;
    amendments: Amendment[];
    onAuthor: (id: string) => void;
}) => {
    const { people, groups, authorIds, rapporteurIds } = dossier;
    const byAuthor = new Map<string | null, Amendment[]>();
    for (const amendment of amendments) {
        const mine = byAuthor.get(amendment.authorId);
        if (mine) mine.push(amendment);
        else byAuthor.set(amendment.authorId, [amendment]);
    }
    const signed = (person: Person) => byAuthor.get(person.id) ?? [];
    const rank = (person: Person) =>
        (authorIds.includes(person.id) ? 2000 : 0) +
        (rapporteurIds.includes(person.id) ? 1000 : 0) +
        signed(person).length;
    return (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...people]
                .sort((a, b) => rank(b) - rank(a))
                .map((person) => {
                    const mine = signed(person);
                    const adopted = mine.filter(
                        (a) => a.fate === "Adopté",
                    ).length;
                    return (
                        <li
                            key={person.id}
                            className="flex items-start gap-3 rounded-md border bg-card p-3"
                        >
                            <PersonAvatar person={person} size="lg" />
                            <div className="min-w-0 flex-1 space-y-1">
                                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                                    {person.name}
                                    {authorIds.includes(person.id) && (
                                        <Badge
                                            variant="secondary"
                                            className="rounded-md"
                                        >
                                            Auteur du texte
                                        </Badge>
                                    )}
                                    {rapporteurIds.includes(person.id) && (
                                        <Badge
                                            variant="outline"
                                            className="rounded-md"
                                        >
                                            Rapporteur
                                        </Badge>
                                    )}
                                </p>
                                <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                                    <GroupTag
                                        group={groups.find(
                                            (g) => g.id === person.groupId,
                                        )}
                                    />
                                    {ROLES[person.role]}
                                </p>
                                {mine.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => onAuthor(person.id)}
                                        className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                                    >
                                        <GitPullRequestIcon className="size-3.5" />
                                        {mine.length} amendement
                                        {mine.length > 1 ? "s" : ""}
                                        {adopted > 0 &&
                                            `, ${adopted} adopté${adopted > 1 ? "s" : ""}`}
                                    </button>
                                )}
                            </div>
                        </li>
                    );
                })}
        </ul>
    );
};
