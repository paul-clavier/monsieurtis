import type { Connector } from "#shared/types";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import {
    AppWindowIcon,
    FolderIcon,
    GlobeIcon,
    SquareTerminalIcon,
    WrenchIcon,
} from "lucide-react";
import type { SimpleIcon } from "simple-icons";
import {
    si1password,
    siAirbyte,
    siAirtable,
    siAtlassian,
    siBitly,
    siBuildkite,
    siCalendly,
    siCloudflare,
    siCloudinary,
    siDatadog,
    siDropbox,
    siGithub,
    siGmail,
    siGooglecalendar,
    siGoogledrive,
    siGrafana,
    siIntercom,
    siKubernetes,
    siLinear,
    siMixpanel,
    siNeon,
    siNetlify,
    siNotion,
    siPaypal,
    siPlanetscale,
    siPosthog,
    siRailway,
    siSanity,
    siScaleway,
    siSentry,
    siSquare,
    siStripe,
    siTodoist,
    siWebflow,
    siWix,
    siZapier,
} from "simple-icons";
import { Mark } from "./rows";

/** The providers' own logos, by id. The others get their first letter. */
const LOGOS: Record<string, SimpleIcon> = {
    "1password": si1password,
    airbyte: siAirbyte,
    airtable: siAirtable,
    atlassian: siAtlassian,
    bitly: siBitly,
    buildkite: siBuildkite,
    calendly: siCalendly,
    cloudflare: siCloudflare,
    cloudinary: siCloudinary,
    datadog: siDatadog,
    dropbox: siDropbox,
    github: siGithub,
    gmail: siGmail,
    "google-calendar": siGooglecalendar,
    "google-drive": siGoogledrive,
    grafana: siGrafana,
    intercom: siIntercom,
    kubernetes: siKubernetes,
    linear: siLinear,
    mixpanel: siMixpanel,
    neon: siNeon,
    netlify: siNetlify,
    notion: siNotion,
    paypal: siPaypal,
    planetscale: siPlanetscale,
    posthog: siPosthog,
    railway: siRailway,
    sanity: siSanity,
    scaleway: siScaleway,
    sentry: siSentry,
    square: siSquare,
    stripe: siStripe,
    todoist: siTodoist,
    webflow: siWebflow,
    wix: siWix,
    zapier: siZapier,
};

export const ProviderMark = ({
    id,
    name,
    icon,
}: {
    id: string | null | undefined;
    name: string;
    /** For what has no logo. */
    icon?: LucideIcon;
}) => {
    const logo = id ? LOGOS[id] : undefined;
    if (!logo) return <Mark name={name} icon={icon} />;
    return (
        // White in both themes: many logos are black.
        <span
            aria-hidden
            className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-md bg-white",
                "ring-1 ring-black/10 ring-inset",
            )}
        >
            <svg viewBox="0 0 24 24" className="size-4.5" fill={`#${logo.hex}`}>
                <path d={logo.path} />
            </svg>
        </span>
    );
};

const ICONS: Record<string, LucideIcon> = {
    files: FolderIcon,
    terminal: SquareTerminalIcon,
    browser: GlobeIcon,
    cli: SquareTerminalIcon,
    local: WrenchIcon,
    builtin: AppWindowIcon,
};

export const ConnectorMark = ({ connector }: { connector: Connector }) => (
    <ProviderMark
        id={connector.provider}
        name={connector.name}
        icon={ICONS[connector.id] ?? ICONS[connector.type]}
    />
);
