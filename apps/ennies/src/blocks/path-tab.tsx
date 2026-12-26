import { Button } from "@monsieurtis/ui/components/button";
import type { LucideIcon } from "lucide-react";
import {
    CheckIcon,
    FileDiffIcon,
    FilePlusIcon,
    HandshakeIcon,
    StampIcon,
    UserIcon,
    UsersIcon,
    XIcon,
    ZapIcon,
} from "lucide-react";
import type { Dossier, Step } from "../domain/dossier.entity.ts";
import { BallotBar, BallotCount } from "./components/ballot-bar.tsx";
import { day } from "./components/format.ts";
import { PersonLine } from "./components/person.tsx";

const ICONS: Record<Step["kind"], LucideIcon> = {
    depot: FilePlusIcon,
    urgence: ZapIcon,
    rapporteur: UserIcon,
    commission: UsersIcon,
    vote: CheckIcon,
    cmp: HandshakeIcon,
    promulgation: StampIcon,
};
const RESULTS = {
    adopte: "Adopté",
    modifie: "Adopté avec modifications",
    rejete: "Rejeté",
};

export const PathTab = ({
    dossier,
    onVersion,
}: {
    dossier: Dossier;
    onVersion: (id: string) => void;
}) => (
    <div className="max-w-3xl space-y-8">
        {dossier.stages.map((stage) => (
            <section key={stage.id}>
                <h2 className="mb-3 text-sm font-semibold">{stage.label}</h2>
                <ol className="ml-3.5 border-l">
                    {stage.steps.map((step, i) => {
                        const vote = dossier.votes.find(
                            (v) => v.id === step.voteId,
                        );
                        const Icon =
                            step.result === "rejete" ? XIcon : ICONS[step.kind];
                        const tone =
                            step.result === "rejete"
                                ? "border-removed/40 bg-removed-line text-removed"
                                : step.result
                                  ? "border-added/40 bg-added-line text-added"
                                  : "bg-background text-muted-foreground";
                        return (
                            <li
                                key={i}
                                className="relative pb-5 pl-7 last:pb-0"
                            >
                                <span
                                    className={`absolute top-0 -left-3.5 flex size-7 items-center justify-center rounded-full border ${tone}`}
                                >
                                    <Icon className="size-3.5" />
                                </span>
                                <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1">
                                    <span className="text-sm font-medium">
                                        {step.label}
                                    </span>
                                    {step.result && step.label !== "Accord" && (
                                        <span
                                            className={`text-sm ${step.result === "rejete" ? "text-removed" : "text-added"}`}
                                        >
                                            {RESULTS[step.result]}
                                        </span>
                                    )}
                                    {step.date && (
                                        <time
                                            dateTime={step.date}
                                            className="text-sm text-muted-foreground"
                                        >
                                            {day(step.date)}
                                        </time>
                                    )}
                                    {step.versionId && (
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            onClick={() =>
                                                onVersion(step.versionId!)
                                            }
                                            className="ml-auto"
                                        >
                                            <FileDiffIcon />
                                            Voir le texte
                                        </Button>
                                    )}
                                </div>
                                {step.personIds.length > 0 && (
                                    <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1.5">
                                        {step.personIds.map((id) => {
                                            const person = dossier.people.find(
                                                (p) => p.id === id,
                                            );
                                            return (
                                                person && (
                                                    <PersonLine
                                                        key={id}
                                                        person={person}
                                                        group={dossier.groups.find(
                                                            (g) =>
                                                                g.id ===
                                                                person.groupId,
                                                        )}
                                                    />
                                                )
                                            );
                                        })}
                                    </div>
                                )}
                                {vote && (
                                    <div className="mt-1.5 flex max-w-sm items-center gap-3">
                                        <BallotCount ballot={vote} />
                                        <BallotBar ballot={vote} />
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ol>
            </section>
        ))}
    </div>
);
