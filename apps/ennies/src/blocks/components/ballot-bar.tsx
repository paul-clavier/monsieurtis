import type { Ballot } from "../../domain/dossier.entity.ts";

export const BallotBar = ({ ballot }: { ballot: Ballot }) => {
    const parts = [
        { n: ballot.for, tone: "bg-added", label: "pour" },
        {
            n: ballot.abstained,
            tone: "bg-muted-foreground/40",
            label: "abstentions",
        },
        { n: ballot.against, tone: "bg-removed", label: "contre" },
    ].filter((part) => part.n > 0);
    return (
        <span
            className="flex h-1.5 w-full gap-px overflow-hidden rounded-full"
            role="img"
            aria-label={parts.map((p) => `${p.n} ${p.label}`).join(", ")}
        >
            {parts.map((p) => (
                <span
                    key={p.label}
                    className={p.tone}
                    style={{ flexGrow: p.n }}
                />
            ))}
        </span>
    );
};

export const BallotCount = ({ ballot }: { ballot: Ballot }) => (
    <span className="font-mono text-xs whitespace-nowrap tabular-nums">
        <span className="text-added" title="Pour">
            {ballot.for}
        </span>
        <span className="text-muted-foreground"> / </span>
        <span className="text-removed" title="Contre">
            {ballot.against}
        </span>
        <span className="text-muted-foreground" title="Abstentions">
            {" "}
            / {ballot.abstained}
        </span>
    </span>
);
