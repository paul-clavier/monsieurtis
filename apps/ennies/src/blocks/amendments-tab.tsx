import { Button } from "@monsieurtis/ui/components/button";
import { Input } from "@monsieurtis/ui/components/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import {
    ChevronDownIcon,
    ExternalLinkIcon,
    FileDiffIcon,
    SearchIcon,
    UsersIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { compare } from "../domain/comparison.ts";
import type { Amendment, Dossier } from "../domain/dossier.entity.ts";
import { joinSentences } from "../domain/instructions.ts";
import { typeset } from "../domain/text.ts";
import { useChosen } from "../hooks/use-amendments.ts";
import { ArticleDiff, Problems } from "./article-diff.tsx";
import { BallotBar, BallotCount } from "./components/ballot-bar.tsx";
import { count } from "./components/format.ts";
import { PersonLine } from "./components/person.tsx";
import { FateBadge } from "./components/status.tsx";

const PAGE = 100;
const ALL = "tous";
const plain = (text: string) =>
    text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

const place = ({ position, articleTitle }: Amendment) =>
    position === "in"
        ? articleTitle
        : `${position === "before" ? "Avant" : "Après"} l’${articleTitle.toLowerCase()}`;

const Detail = ({
    dossier,
    amendment,
    onCompare,
}: {
    dossier: Dossier;
    amendment: Amendment;
    onCompare: () => void;
}) => {
    const { versionId, amends } = amendment;
    const chosen = useMemo(() => [amendment], [amendment]);
    const words = useChosen(dossier, chosen);
    const { dispositif = [], summary = [] } = words.amendments[0] ?? {};
    const vote = dossier.votes.find((v) => v.id === amendment.voteId);
    const { texts, problems } = useMemo(() => {
        const from = { versionId, amendments: [] };
        const to = { versionId, amendments: words.amendments };
        const law = compare(dossier, "loi", from, to, words.law);
        // What an amendment does to the bill is shown when the law doesn't move.
        const changed = law.texts.filter((t) => t.changed);
        const shown = changed.length
            ? changed
            : compare(dossier, "projet", from, to).texts.filter(
                  (t) => t.changed,
              );
        return {
            texts: shown,
            problems: law.amendmentTraces.flatMap(
                ({ from: source, instruction, outcome }) =>
                    outcome.status === "applied"
                        ? []
                        : [
                              {
                                  from: source,
                                  instruction,
                                  reason: outcome.reason,
                              },
                          ],
            ),
        };
    }, [dossier, versionId, words]);
    return (
        <div className="space-y-4 border-t bg-muted/50 p-4">
            {!words.ready && (
                <p className="text-sm text-muted-foreground">
                    {words.error ?? "Chargement…"}
                </p>
            )}
            {amendment.file === null && (
                <p className="text-sm text-muted-foreground">
                    Texte non publié
                </p>
            )}
            {dispositif.length > 0 && (
                <div className="space-y-1 rounded-md border bg-card p-3 font-mono text-xs/5 break-words">
                    {joinSentences(dispositif).map((p, i) => (
                        <p key={i}>{typeset(p)}</p>
                    ))}
                </div>
            )}
            <Problems items={problems} />
            {!amends &&
                texts.map((text) => (
                    <ArticleDiff key={text.key} text={text} view="unifie" />
                ))}
            {summary.length > 0 && (
                <details className="group/why text-sm">
                    <summary className="flex list-none items-center gap-1.5 text-muted-foreground hover:text-foreground">
                        <ChevronDownIcon className="size-4 -rotate-90 transition-transform group-open/why:rotate-0" />
                        Exposé des motifs
                    </summary>
                    <div className="max-w-3xl space-y-2 pt-2 pl-5.5">
                        {summary.map((p, i) => (
                            <p key={i}>{typeset(p)}</p>
                        ))}
                    </div>
                </details>
            )}
            {vote && (
                <div className="flex max-w-md items-center gap-3">
                    <BallotCount ballot={vote} />
                    <BallotBar ballot={vote} />
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                {dispositif.length > 0 && !amends && (
                    <Button size="sm" variant="outline" onClick={onCompare}>
                        <FileDiffIcon />
                        Ouvrir dans le comparateur
                    </Button>
                )}
                <Button size="sm" variant="ghost" asChild>
                    <a
                        href={`https://www.assemblee-nationale.fr/dyn/opendata/${amendment.id}.html`}
                        target="_blank"
                        rel="noreferrer"
                    >
                        <ExternalLinkIcon />
                        Texte officiel
                    </a>
                </Button>
            </div>
        </div>
    );
};

const Filter = ({
    label,
    value,
    all,
    options,
    onChange,
}: {
    label: string;
    value: string;
    all: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
}) => (
    <Select value={value} onValueChange={onChange}>
        <SelectTrigger size="sm" aria-label={label}>
            <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
            <SelectItem value={ALL}>{all}</SelectItem>
            {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                    {o.label}
                </SelectItem>
            ))}
        </SelectContent>
    </Select>
);

export const AmendmentsTab = ({
    dossier,
    amendments,
    authorId,
    onAuthor,
    onCompare,
}: {
    dossier: Dossier;
    amendments: Amendment[];
    authorId: string | null;
    onAuthor: (id: string | null) => void;
    onCompare: (amendment: Amendment) => void;
}) => {
    const [search, setSearch] = useState("");
    const [fate, setFate] = useState(ALL);
    const [version, setVersion] = useState(ALL);
    const [group, setGroup] = useState(ALL);
    const [open, setOpen] = useState<string | null>(null);
    const { people, groups, versions } = dossier;
    const [limit, setLimit] = useState(PAGE);
    const words = plain(search);
    const shown = amendments.filter(
        (a) =>
            (fate === ALL || a.fate === fate) &&
            (version === ALL || a.versionId === version) &&
            (group === ALL || a.groupId === group) &&
            (!authorId || a.authorId === authorId) &&
            (!words ||
                plain(
                    [
                        a.number,
                        a.author,
                        people.find((p) => p.id === a.authorId)?.name,
                        place(a),
                    ].join(" "),
                ).includes(words)),
    );
    const author = people.find((p) => p.id === authorId);
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-52 flex-1">
                    <SearchIcon className="absolute top-2 left-2.5 size-4 text-muted-foreground" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label="Rechercher"
                        placeholder="Rechercher"
                        className="h-8 pl-8"
                    />
                </div>
                <Filter
                    label="Version"
                    value={version}
                    all="Toutes les versions"
                    onChange={setVersion}
                    options={versions
                        .filter((v) =>
                            amendments.some((a) => a.versionId === v.id),
                        )
                        .map((v) => ({ value: v.id, label: v.label }))}
                />
                <Filter
                    label="Sort"
                    value={fate}
                    all="Tous les sorts"
                    onChange={setFate}
                    options={[...new Set(amendments.map((a) => a.fate))]
                        .sort()
                        .map((f) => ({ value: f, label: f }))}
                />
                <Filter
                    label="Groupe"
                    value={group}
                    all="Tous les groupes"
                    onChange={setGroup}
                    options={groups
                        .filter((g) =>
                            amendments.some((a) => a.groupId === g.id),
                        )
                        .map((g) => ({ value: g.id, label: g.short }))}
                />
                {author && (
                    <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onAuthor(null)}
                    >
                        {author.name} ×
                    </Button>
                )}
            </div>
            <div className="overflow-hidden rounded-md border">
                <p
                    className="border-b bg-muted px-4 py-2 text-sm text-muted-foreground"
                    aria-live="polite"
                >
                    {count(shown.length, "amendement")}
                </p>
                <ul className="divide-y">
                    {shown.slice(0, limit).map((a) => {
                        const person = people.find((p) => p.id === a.authorId);
                        const isOpen = open === a.id;
                        return (
                            <li key={a.id}>
                                <button
                                    type="button"
                                    aria-expanded={isOpen}
                                    onClick={() =>
                                        setOpen(isOpen ? null : a.id)
                                    }
                                    className="flex w-full flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-left hover:bg-accent/60"
                                >
                                    <ChevronDownIcon
                                        className={`size-4 text-muted-foreground transition-transform ${isOpen ? "" : "-rotate-90"}`}
                                    />
                                    <span className="w-20 font-mono text-sm font-medium">
                                        {a.number}
                                    </span>
                                    <span className="w-36 truncate text-sm text-muted-foreground">
                                        {place(a)}
                                    </span>
                                    {person ? (
                                        <PersonLine
                                            person={person}
                                            group={groups.find(
                                                (g) => g.id === a.groupId,
                                            )}
                                        />
                                    ) : (
                                        <span className="text-sm">
                                            {a.author}
                                        </span>
                                    )}
                                    <span className="ml-auto flex items-center gap-3">
                                        {a.cosigners > 0 && (
                                            <span
                                                className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums"
                                                title={count(
                                                    a.cosigners,
                                                    "cosignataire",
                                                )}
                                            >
                                                <UsersIcon className="size-3.5" />
                                                {a.cosigners}
                                            </span>
                                        )}
                                        <FateBadge fate={a.fate} />
                                    </span>
                                </button>
                                {isOpen && (
                                    <Detail
                                        dossier={dossier}
                                        amendment={a}
                                        onCompare={() => onCompare(a)}
                                    />
                                )}
                            </li>
                        );
                    })}
                </ul>
                {shown.length > limit && (
                    <Button
                        variant="ghost"
                        className="w-full rounded-none border-t"
                        onClick={() => setLimit(limit + PAGE)}
                    >
                        Afficher la suite
                    </Button>
                )}
            </div>
        </div>
    );
};
