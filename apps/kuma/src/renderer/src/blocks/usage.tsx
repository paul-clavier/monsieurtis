import { act, useApi } from "#/api";
import { useNavigation } from "#/hooks/navigation";
import { dollars, resetTime, tokens } from "#/utils/format";
import type { Provider } from "#shared/models";
import { PROVIDER_NAMES, providerOf } from "#shared/models";
import type { ProviderUsage, TokenCount, UsageLimit } from "#shared/usage";
import { highest, USAGE_URLS } from "#shared/usage";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@monsieurtis/ui/components/popover";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import { Row } from "./rows";

/** From here on, the user should know before the next message. */
const NEARLY_OUT = 90;

const Bar = ({ limit }: { limit: UsageLimit }) => {
    const { name, percent, detail, resetsAt } = limit;
    const shown = Math.round(percent);
    return (
        <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
                <span className="truncate">{name}</span>
                <span className="shrink-0 tabular-nums">
                    {detail ?? `${shown}%`}
                </span>
            </div>
            <div
                role="progressbar"
                aria-label={name}
                aria-valuenow={shown}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
                <div
                    className={cn(
                        "h-full rounded-full",
                        percent >= NEARLY_OUT ? "bg-destructive" : "bg-paw",
                    )}
                    style={{ width: `${percent}%` }}
                />
            </div>
            {resetsAt !== null && (
                <span className="text-muted-foreground">
                    Resets {resetTime(resetsAt)}
                </span>
            )}
        </div>
    );
};

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
    <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">{name}</span>
        <span className="tabular-nums">{children}</span>
    </div>
);

const isNone = ({ input, output }: TokenCount) => input + output === 0;

const count = (used: TokenCount) =>
    isNone(used)
        ? "None"
        : `${tokens(used.input)} in, ${tokens(used.output)} out`;

const Details = ({ usage }: { usage: ProviderUsage }) => (
    <div className="flex flex-col gap-3 text-xs">
        {usage.limits.map((limit) => (
            <Bar key={limit.name} limit={limit} />
        ))}
        {usage.error && <p className="text-muted-foreground">{usage.error}</p>}
        <div className="flex flex-col gap-1">
            {usage.facts.map(({ name, value }) => (
                <Fact key={name} name={name}>
                    {value}
                </Fact>
            ))}
            {isNone(usage.month) ? (
                <Fact name="Kuma's tokens">None yet</Fact>
            ) : (
                <>
                    <Fact name="Kuma's tokens today">{count(usage.today)}</Fact>
                    <Fact name="Kuma's tokens, 30 days">
                        {count(usage.month)}
                    </Fact>
                </>
            )}
        </div>
    </div>
);

const UsagePage = ({ provider }: { provider: Provider }) => (
    <Button
        type="button"
        size="xs"
        variant="link"
        className="px-0 text-muted-foreground"
        onClick={() => void act("openExternal", USAGE_URLS[provider])}
    >
        Open usage page
    </Button>
);

const Ring = ({ percent }: { percent: number }) => (
    <svg viewBox="0 0 16 16" fill="none" strokeWidth="2.5" aria-hidden>
        <circle cx="8" cy="8" r="6" className="stroke-muted-foreground/30" />
        {percent > 0 && (
            <circle
                cx="8"
                cy="8"
                r="6"
                pathLength="100"
                strokeDasharray={`${percent} 100`}
                transform="rotate(-90 8 8)"
                className={
                    percent >= NEARLY_OUT ? "stroke-destructive" : "stroke-paw"
                }
            />
        )}
    </svg>
);

/** Next to the model: how much of what its provider allows is gone. */
export const UsageRing = ({
    model,
    remote = false,
}: {
    /** `null`: the default model of the settings. */
    model: string | null;
    remote?: boolean;
}) => {
    const { data: state } = useApi("getState");
    const used = model ?? state?.model;
    if (!state || !used) return null;
    // The server only has OpenRouter.
    const provider = remote ? "openrouter" : providerOf(used);
    if (state.accounts[provider].status !== "ready") return null;
    return <ReadyRing provider={provider} model={used} />;
};

const ReadyRing = ({
    provider,
    model,
}: {
    provider: Provider;
    model: string;
}) => {
    const { go } = useNavigation();
    const [open, setOpen] = useState(false);
    const { data: usage, refetch } = useApi("getUsage", provider, model);
    const percent = highest(usage?.limits ?? []);
    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                // It may have been used elsewhere.
                if (next) void refetch();
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={
                        usage?.limits.length
                            ? `Usage: ${Math.round(percent)}%`
                            : "Usage"
                    }
                >
                    <Ring percent={percent} />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className="flex w-72 flex-col gap-3 p-3"
            >
                <h3 className="text-sm font-medium">
                    {PROVIDER_NAMES[provider]}
                </h3>
                {usage ? <Details usage={usage} /> : <Spinner />}
                <div className="flex justify-between">
                    <UsagePage provider={provider} />
                    <Button
                        type="button"
                        size="xs"
                        variant="link"
                        className="px-0 text-muted-foreground"
                        onClick={() => {
                            setOpen(false);
                            go({ page: "settings" });
                        }}
                    >
                        All providers
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
};

/** What a provider's row does when it is clicked, once there is usage to show. */
export type Fold = Pick<ComponentProps<typeof Row>, "onOpen" | "expanded">;

/** A provider's row in Settings, which unfolds what was used. */
export const WithUsage = ({
    provider,
    children,
}: {
    provider: Provider;
    children: (fold: Fold) => ReactNode;
}) => {
    const { data: state } = useApi("getState");
    const [open, setOpen] = useState(false);
    const isReady = state?.accounts[provider].status === "ready";
    return (
        <div className="border-border">
            {children(
                isReady ? { onOpen: () => setOpen(!open), expanded: open } : {},
            )}
            {isReady && open && <SettingsUsage provider={provider} />}
        </div>
    );
};

const SettingsUsage = ({ provider }: { provider: Provider }) => {
    const { data: usage } = useApi("getUsage", provider, null);
    if (!usage) return <Spinner className="mx-4 mt-2 mb-3" />;
    return (
        <div className="flex max-w-md flex-col items-start gap-1 px-4 pt-2 pb-3 *:first:w-full">
            <Details usage={usage} />
            <UsagePage provider={provider} />
        </div>
    );
};

/** What Modal says was spent. */
export const RemoteSpending = () => {
    const { data, isLoading, error } = useApi("getRemoteUsage");
    return (
        <Row
            name="Spent this month"
            status={isLoading && <Spinner className="size-3" />}
            detail={
                data
                    ? `${dollars(data.account)} on the whole Modal account, ${dollars(data.billed)} to pay after credits`
                    : error
                      ? "Modal didn't give its figures"
                      : "On Modal"
            }
        >
            {data && data.kuma !== null && (
                <span className="text-sm tabular-nums">
                    {dollars(data.kuma)} for Kuma
                </span>
            )}
        </Row>
    );
};
