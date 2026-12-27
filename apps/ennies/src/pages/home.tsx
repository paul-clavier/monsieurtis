import {
    Avatar,
    AvatarFallback,
    AvatarImage,
} from "@monsieurtis/ui/components/avatar";
import { Button } from "@monsieurtis/ui/components/button";
import { Input } from "@monsieurtis/ui/components/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import { GitPullRequestIcon, SearchIcon, VoteIcon } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { day } from "../blocks/components/format.ts";
import { Link } from "../blocks/components/link.tsx";
import { STATUS, StatusBadge } from "../blocks/components/status.tsx";
import type { DossierSummary } from "../domain/dossier.entity.ts";
import { useData } from "../hooks/use-data.ts";
import { useLocation, useSetSearch } from "../hooks/use-search-state.ts";

const PAGE = 50;
const ALL = "tous";
const plain = (text: string) =>
    text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[’']/g, " ")
        .toLowerCase();

const KINDS = [
    { value: "projet", label: "Projets (Gouvernement)" },
    { value: "proposition", label: "Propositions (parlementaires)" },
];
const SORTS = [
    { value: "date", label: "Plus récents" },
    { value: "amendements", label: "Plus amendés" },
    { value: "votes", label: "Plus votés" },
];

const Choice = ({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
}) => (
    <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
            <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
            {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                    {o.label}
                </SelectItem>
            ))}
        </SelectContent>
    </Select>
);

const Row = ({ bill }: { bill: DossierSummary }) => (
    <Link
        to={`/${bill.id}`}
        className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 hover:bg-accent/60"
    >
        <span className="min-w-0 flex-1 basis-80 space-y-1">
            <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-primary">{bill.title}</span>
                <StatusBadge status={bill.status} />
            </span>
            <span className="block text-sm text-muted-foreground">
                {bill.kind} · {bill.step}, {day(bill.date)}
            </span>
        </span>
        {bill.author && (
            <span className="flex items-center gap-2 text-sm">
                <Avatar size="sm">
                    {bill.photo && (
                        <AvatarImage
                            src={bill.photo}
                            alt=""
                            loading="lazy"
                            className="object-cover"
                        />
                    )}
                    <AvatarFallback>
                        {bill.author
                            .split(/[\s-]/)
                            .map((p) => p[0])
                            .slice(0, 2)
                            .join("")}
                    </AvatarFallback>
                </Avatar>
                {bill.author}
                {bill.group && (
                    <span className="text-xs text-muted-foreground">
                        {bill.group}
                    </span>
                )}
            </span>
        )}
        <span className="flex w-32 gap-4 text-sm text-muted-foreground tabular-nums sm:justify-end">
            {bill.amendments > 0 && (
                <span className="flex items-center gap-1.5" title="Amendements">
                    <GitPullRequestIcon className="size-4" />
                    {bill.amendments.toLocaleString("fr-FR")}
                </span>
            )}
            {bill.votes > 0 && (
                <span className="flex items-center gap-1.5" title="Scrutins">
                    <VoteIcon className="size-4" />
                    {bill.votes}
                </span>
            )}
        </span>
    </Link>
);

export const Home = () => {
    const loaded = useData<{ date: string; bills: DossierSummary[] }>("index");
    const { searchParams } = useLocation();
    const setParams = useSetSearch();
    const [limit, setLimit] = useState(PAGE);
    const search = searchParams.get("q") ?? "";
    const status = searchParams.get("etat") ?? ALL;
    const kind = searchParams.get("type") ?? ALL;
    const sort = searchParams.get("tri") ?? "date";
    const words = useDeferredValue(search);

    const bills = loaded && "data" in loaded ? loaded.data.bills : null;
    const searchable = useMemo(
        () =>
            (bills ?? []).map((bill) => ({
                bill,
                text: plain(`${bill.title} ${bill.author} ${bill.group}`),
            })),
        [bills],
    );
    const shown = useMemo(() => {
        const terms = plain(words).split(/\s+/).filter(Boolean);
        const found = searchable
            .filter(
                ({ bill, text }) =>
                    terms.every((term) => text.includes(term)) &&
                    (status === ALL || bill.status === status) &&
                    (kind === ALL || bill.kind.toLowerCase().startsWith(kind)),
            )
            .map(({ bill }) => bill);
        // They come sorted by date.
        return sort === "date"
            ? found
            : found.sort((a, b) =>
                  sort === "votes"
                      ? b.votes - a.votes
                      : b.amendments - a.amendments,
              );
    }, [searchable, words, status, kind, sort]);
    const choose = (name: string) => (value: string) => {
        setLimit(PAGE);
        setParams({ [name]: value === ALL || value === "date" ? null : value });
    };

    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6">
            <h1 className="text-2xl font-semibold tracking-tight">
                Textes de loi
            </h1>
            <div className="flex flex-wrap gap-2">
                <div className="relative min-w-60 flex-1">
                    <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                    <Input
                        value={search}
                        aria-label="Rechercher"
                        placeholder="Titre, auteur ou groupe"
                        className="pl-8"
                        onChange={(event) => {
                            setLimit(PAGE);
                            setParams({ q: event.target.value });
                        }}
                    />
                </div>
                <Choice
                    label="État"
                    value={status}
                    onChange={choose("etat")}
                    options={[
                        { value: ALL, label: "Tous les états" },
                        ...Object.entries(STATUS).map(([value, { label }]) => ({
                            value,
                            label,
                        })),
                    ]}
                />
                <Choice
                    label="Type"
                    value={kind}
                    onChange={choose("type")}
                    options={[
                        { value: ALL, label: "Projets et propositions" },
                        ...KINDS,
                    ]}
                />
                <Choice
                    label="Tri"
                    value={sort}
                    onChange={choose("tri")}
                    options={SORTS}
                />
            </div>
            {loaded && "error" in loaded && (
                <p className="text-sm text-removed">{loaded.error}</p>
            )}
            {bills && (
                <div className="overflow-hidden rounded-md border">
                    <p
                        className="border-b bg-muted px-4 py-2 text-sm text-muted-foreground"
                        aria-live="polite"
                    >
                        {shown.length.toLocaleString("fr-FR")} texte
                        {shown.length > 1 ? "s" : ""} depuis juillet 2024
                    </p>
                    <ul className="divide-y">
                        {shown.slice(0, limit).map((bill) => (
                            <li key={bill.id}>
                                <Row bill={bill} />
                            </li>
                        ))}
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
            )}
        </main>
    );
};
