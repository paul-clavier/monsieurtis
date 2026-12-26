import { CheckIcon } from "lucide-react";
import type { Dossier } from "../domain/dossier.entity.ts";

const NAMES = {
    assemblee: "Assemblée",
    senat: "Sénat",
    cmp: "Accord",
    promulgation: "Promulgation",
};

/** Where the bill is, from the chamber that saw it first to its promulgation. */
export const Progress = ({
    dossier: { stages, status },
}: {
    dossier: Dossier;
}) => {
    const done = stages.map((stage, i) => ({
        name: NAMES[stage.chamber],
        state:
            i < stages.length - 1 || status !== "discussion"
                ? "done"
                : "current",
    }));
    const steps =
        status === "promulguee"
            ? done
            : [...done, { name: NAMES.promulgation, state: "next" }];
    return (
        <ol
            className="flex flex-wrap items-center gap-y-2 text-sm"
            aria-label="Avancement"
        >
            {steps.map(({ name, state }, i) => (
                <li
                    key={i}
                    className="flex items-center"
                    aria-current={state === "current" ? "step" : undefined}
                >
                    {i > 0 && (
                        <span
                            className={`mx-2 h-px w-5 sm:w-10 ${state === "next" ? "bg-border" : "bg-primary"}`}
                        />
                    )}
                    <span
                        className={`mr-1.5 flex size-4 items-center justify-center rounded-full border ${state === "done" ? "border-primary bg-primary text-primary-foreground" : state === "current" ? "border-4 border-primary" : ""}`}
                    >
                        {state === "done" && <CheckIcon className="size-3" />}
                    </span>
                    <span
                        className={
                            state === "next" ? "text-muted-foreground" : ""
                        }
                    >
                        {name}
                    </span>
                </li>
            ))}
        </ol>
    );
};
