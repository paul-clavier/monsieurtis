import type { ConnectorProvider } from "#shared/connector-providers";
import {
    CATEGORIES,
    CONNECTOR_PROVIDERS,
    searchProviders,
} from "#shared/connector-providers";
import type { Connector } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import { DialogHeader, DialogTitle } from "@monsieurtis/ui/components/dialog";
import { Input } from "@monsieurtis/ui/components/input";
import { SearchIcon } from "lucide-react";
import { useState } from "react";
import { ProviderMark } from "./connector-mark";

interface Picking {
    connectors: Connector[];
    onPick: (provider: ConnectorProvider) => void;
    /** For a provider that isn't in the list. */
    onCustom: () => void;
}

const Search = ({
    value,
    onChange,
}: {
    value: string;
    onChange: (value: string) => void;
}) => (
    <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
            type="search"
            aria-label="Search providers"
            placeholder="Search providers"
            className="pl-9"
            value={value}
            onChange={(e) => onChange(e.target.value)}
        />
    </div>
);

const Tile = ({
    provider: { id, name, description },
    count,
    onClick,
}: {
    provider: ConnectorProvider;
    /** How many accounts are connected. */
    count: number;
    onClick: () => void;
}) => (
    <button
        type="button"
        aria-label={`Connect ${name}`}
        className="flex min-w-0 items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onClick}
    >
        <ProviderMark id={id} name={name} />
        <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span
                className="block truncate text-xs text-muted-foreground"
                title={description}
            >
                {count > 0 ? `${count} connected` : description}
            </span>
        </span>
    </button>
);

const Grid = ({
    providers,
    connectors,
    onPick,
}: {
    providers: ConnectorProvider[];
} & Omit<Picking, "onCustom">) => (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        {providers.map((provider) => (
            <Tile
                key={provider.id}
                provider={provider}
                count={
                    connectors.filter((c) => c.provider === provider.id).length
                }
                onClick={() => onPick(provider)}
            />
        ))}
    </div>
);

const Found = ({
    query,
    onCustom,
    ...picking
}: { query: string } & Picking) => {
    const found = searchProviders(query);
    if (found.length > 0) return <Grid providers={found} {...picking} />;
    return (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
            Not in the list. If it has an MCP server, you can add its address.
            <Button size="sm" variant="outline" onClick={onCustom}>
                Add MCP server
            </Button>
        </div>
    );
};

/** The best known ones, and all of them for who searches. */
export const ProviderPicker = ({
    onBrowse,
    ...picking
}: Picking & { onBrowse: () => void }) => {
    const [query, setQuery] = useState("");
    return (
        <>
            <Search value={query} onChange={setQuery} />
            {query.trim() ? (
                <Found query={query} {...picking} />
            ) : (
                <>
                    <Grid
                        providers={CONNECTOR_PROVIDERS.filter((p) => p.popular)}
                        connectors={picking.connectors}
                        onPick={picking.onPick}
                    />
                    <Button
                        size="sm"
                        variant="outline"
                        className="self-center"
                        onClick={onBrowse}
                    >
                        Browse all {CONNECTOR_PROVIDERS.length} providers
                    </Button>
                </>
            )}
        </>
    );
};

/** All of them by category, in a dialog. */
export const AllProviders = (picking: Picking) => {
    const [query, setQuery] = useState("");
    return (
        <div className="flex h-[75vh] min-w-0 flex-col gap-4">
            <DialogHeader>
                <DialogTitle>Providers</DialogTitle>
            </DialogHeader>
            <Search value={query} onChange={setQuery} />
            {/* Room for the focus ring of the tiles. */}
            <div className="-m-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-1">
                {query.trim() ? (
                    <Found query={query} {...picking} />
                ) : (
                    CATEGORIES.map((category) => (
                        <section key={category} className="flex flex-col gap-2">
                            <h3 className="text-xs font-medium text-muted-foreground">
                                {category}
                            </h3>
                            <Grid
                                providers={CONNECTOR_PROVIDERS.filter(
                                    (p) => p.category === category,
                                )}
                                connectors={picking.connectors}
                                onPick={picking.onPick}
                            />
                        </section>
                    ))
                )}
            </div>
        </div>
    );
};
