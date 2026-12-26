import {
    CheckIcon,
    ChevronDownIcon,
    ExternalLinkIcon,
    XIcon,
} from "lucide-react";
import type { Dossier } from "../domain/dossier.entity.ts";
import { BallotBar, BallotCount } from "./components/ballot-bar.tsx";
import { day } from "./components/format.ts";
import { GroupTag } from "./components/person.tsx";

export const VotesTab = ({
    dossier: { votes, groups },
}: {
    dossier: Dossier;
}) => (
    <div className="overflow-hidden rounded-md border">
        <div className="flex gap-4 border-b bg-muted px-4 py-2 text-xs text-muted-foreground">
            <span>Scrutin</span>
            <span className="ml-auto">Pour / contre / abstentions</span>
        </div>
        <div className="divide-y">
            {votes.map((vote) => (
                <details key={vote.id} className="group/vote">
                    <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 hover:bg-accent/60">
                        <ChevronDownIcon className="size-4 -rotate-90 text-muted-foreground transition-transform group-open/vote:rotate-0" />
                        {vote.adopted ? (
                            <CheckIcon
                                className="size-4 text-added"
                                aria-label="Adopté"
                            />
                        ) : (
                            <XIcon
                                className="size-4 text-removed"
                                aria-label="Rejeté"
                            />
                        )}
                        <span className="min-w-0 flex-1 basis-60 text-sm">
                            {vote.title}
                            <time
                                dateTime={vote.date}
                                className="ml-2 text-xs whitespace-nowrap text-muted-foreground"
                            >
                                {day(vote.date)}
                            </time>
                        </span>
                        <span className="flex w-52 items-center gap-3">
                            <BallotBar ballot={vote} />
                            <BallotCount ballot={vote} />
                        </span>
                    </summary>
                    <div className="border-t bg-muted/50 px-4 py-3">
                        <ul className="grid gap-x-10 gap-y-2 md:grid-cols-2">
                            {vote.groups
                                .filter(
                                    (g) => g.for + g.against + g.abstained > 0,
                                )
                                .map((g) => (
                                    <li
                                        key={g.groupId}
                                        className="flex items-center gap-3"
                                    >
                                        <span className="min-w-0 flex-1 truncate">
                                            <GroupTag
                                                group={groups.find(
                                                    (x) => x.id === g.groupId,
                                                )}
                                                full
                                            />
                                        </span>
                                        <span className="w-24">
                                            <BallotBar ballot={g} />
                                        </span>
                                        <span className="w-20 text-right">
                                            <BallotCount ballot={g} />
                                        </span>
                                    </li>
                                ))}
                        </ul>
                        <a
                            href={vote.url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-3 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                        >
                            <ExternalLinkIcon className="size-3.5" />
                            Scrutin n° {vote.number}
                        </a>
                    </div>
                </details>
            ))}
        </div>
    </div>
);
