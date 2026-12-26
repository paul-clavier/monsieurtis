import { invoke, useApi } from "#/api";
import type { View } from "#/hooks/navigation";
import { useNavigation } from "#/hooks/navigation";
import { timeAgo } from "#/utils/format";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandShortcut,
} from "@monsieurtis/ui/components/command";
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
    CableIcon,
    FileCode2Icon,
    MessageSquareIcon,
    PlusIcon,
    ScrollTextIcon,
    SettingsIcon,
    SparklesIcon,
    UserRoundIcon,
    ZapIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

const PAGES: { label: string; view: View; icon: typeof ZapIcon }[] = [
    { label: "Artefacts", view: { page: "artefacts" }, icon: FileCode2Icon },
    {
        label: "Scripts",
        view: { page: "artefacts", tab: "scripts" },
        icon: ScrollTextIcon,
    },
    { label: "Triggers", view: { page: "triggers" }, icon: ZapIcon },
    { label: "Profiles", view: { page: "profiles" }, icon: UserRoundIcon },
    { label: "Connectors", view: { page: "connectors" }, icon: CableIcon },
    { label: "Skills", view: { page: "skills" }, icon: SparklesIcon },
    { label: "Settings", view: { page: "settings" }, icon: SettingsIcon },
];

export const SearchDialog = () => {
    const { dialog, openDialog } = useNavigation();
    const open = dialog === "search";
    return (
        <Dialog open={open} onOpenChange={(o) => !o && openDialog(null)}>
            <DialogContent
                className="top-[15vh] translate-y-0 overflow-hidden rounded-2xl p-0 sm:max-w-xl"
                showCloseButton={false}
                aria-describedby={undefined}
            >
                <DialogTitle className="sr-only">Rechercher</DialogTitle>
                {open && <SearchForm />}
            </DialogContent>
        </Dialog>
    );
};

const SearchForm = () => {
    const { go, openDialog } = useNavigation();
    const [input, setInput] = useState("");
    const [selected, setSelected] = useState("");
    const query = input.trim();
    const { data: hits = [] } = useQuery({
        queryKey: ["search", query],
        queryFn: () => invoke("search", query),
        placeholderData: keepPreviousData,
        gcTime: 0,
    });
    const { data: allArtefacts = [] } = useApi("listArtefacts");

    const matches = (label: string) =>
        label.toLowerCase().includes(query.toLowerCase());
    const artefacts = query ? allArtefacts.filter((a) => matches(a.title)) : [];
    const pages = PAGES.filter((p) => matches(p.label));
    const creates = matches("Créer");

    // Enter opens the first result, whatever arrived last.
    const first =
        hits[0]?.sessionId ??
        artefacts[0]?.id ??
        (creates ? "create" : pages[0]?.label) ??
        "";
    useEffect(() => setSelected(first), [first, query]);

    return (
        <Command
            shouldFilter={false}
            className="rounded-none bg-transparent **:data-[slot=command-input-wrapper]:h-12 **:data-[slot=command-input-wrapper]:px-4 **:data-[slot=command-item]:min-h-9 **:data-[slot=command-item]:rounded-md **:data-[slot=command-item]:px-3"
            value={selected}
            onValueChange={setSelected}
        >
            <CommandInput
                placeholder="Rechercher"
                value={input}
                onValueChange={setInput}
            />
            <CommandList className="max-h-[50vh] p-1.5">
                <CommandEmpty>No results</CommandEmpty>
                {hits.length > 0 && (
                    <CommandGroup heading="Sessions">
                        {hits.map((hit) => (
                            <CommandItem
                                key={hit.sessionId}
                                value={hit.sessionId}
                                onSelect={() =>
                                    go({ page: "session", id: hit.sessionId })
                                }
                            >
                                <MessageSquareIcon />
                                <div className="min-w-0 flex-1">
                                    <div className="truncate">{hit.title}</div>
                                    {query &&
                                        hit.snippet &&
                                        hit.snippet !== hit.title && (
                                            <div className="truncate text-xs text-muted-foreground">
                                                {hit.snippet}
                                            </div>
                                        )}
                                </div>
                                <CommandShortcut>
                                    {timeAgo(hit.updatedAt)}
                                </CommandShortcut>
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                {artefacts.length > 0 && (
                    <CommandGroup heading="Artefacts">
                        {artefacts.map((artefact) => (
                            <CommandItem
                                key={artefact.id}
                                value={artefact.id}
                                onSelect={() =>
                                    go({ page: "artefacts", id: artefact.id })
                                }
                            >
                                <FileCode2Icon /> {artefact.title}
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                {(creates || pages.length > 0) && (
                    <CommandGroup heading="Go to">
                        {creates && (
                            <CommandItem
                                value="create"
                                onSelect={() => openDialog("new-session")}
                            >
                                <PlusIcon /> Créer
                                <CommandShortcut>⌘N</CommandShortcut>
                            </CommandItem>
                        )}
                        {pages.map(({ label, view, icon: Icon }) => (
                            <CommandItem
                                key={label}
                                value={label}
                                onSelect={() => go(view)}
                            >
                                <Icon /> {label}
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
            </CommandList>
        </Command>
    );
};
