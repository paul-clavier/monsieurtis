import { act } from "#/api";
import type { KeyName } from "#shared/types";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
import { ChevronRightIcon, ExternalLinkIcon } from "lucide-react";

interface Guide {
    steps: string[];
    /** The provider's own pages, for what the steps leave out. */
    links: { label: string; url: string }[];
}

const GUIDES: Record<KeyName, Guide> = {
    openrouter: {
        steps: [
            "Open OpenRouter’s keys page with the button above, and sign in or create an account.",
            "Create a key: name it “Kuma”, and set a credit limit if you have credits.",
            "Copy the key right away: OpenRouter only shows it once. It starts with sk-or-.",
            "Paste it below.",
        ],
        links: [
            {
                label: "About API keys",
                url: "https://openrouter.ai/docs/api-reference/authentication",
            },
            {
                label: "Limits of free models",
                url: "https://openrouter.ai/docs/api-reference/limits",
            },
        ],
    },
    gemini: {
        steps: [
            "Open Google AI Studio with the button above, and sign in with your Google account.",
            "The first time, accept the terms: Google makes a project for you.",
            "Click “Create API key”, and pick a project if it asks for one.",
            "Copy the key and paste it below. If it’s refused, wait a minute: a new key takes a moment to work.",
        ],
        links: [
            {
                label: "About Gemini keys",
                url: "https://aistudio.google.com/docs/api-key",
            },
            {
                label: "Limits",
                url: "https://aistudio.google.com/docs/rate-limits",
            },
            {
                label: "Prices and free tier",
                url: "https://aistudio.google.com/docs/pricing",
            },
        ],
    },
    groq: {
        steps: [
            "Open Groq’s keys page with the button above, and sign in or create an account.",
            "Create an API key, and name it “Kuma”.",
            "Copy the key before you close its window. It starts with gsk_.",
            "Paste it below.",
        ],
        links: [
            {
                label: "Get started",
                url: "https://console.groq.com/docs/quickstart",
            },
            {
                label: "Limits",
                url: "https://console.groq.com/docs/rate-limits",
            },
            {
                label: "What Groq keeps",
                url: "https://console.groq.com/docs/your-data",
            },
        ],
    },
    modal: {
        steps: [
            "Open Modal’s tokens page with the button above, and sign in or create an account.",
            "Create a token.",
            "Copy both parts before you close the page: the ID starts with ak-, the secret with as-.",
            "Paste them below.",
        ],
        links: [
            {
                label: "About tokens",
                url: "https://modal.com/docs/reference/modal.config",
            },
            { label: "Prices", url: "https://modal.com/pricing" },
        ],
    },
    google: {
        steps: [
            "Open Google Cloud with the button above, and sign in with the account whose Gmail, Drive or Calendar you want.",
            "Under “Select Project”, pick a project or click “Create a new project”.",
            "Name it “Kuma”, and keep “Use this client for an AI-powered agent” checked.",
            "Agree to the policy and click “Continue”.",
            "Copy the client ID and the secret right away: Google only shows the whole secret once.",
            "Paste them below. The same client works for Gmail, Drive and Calendar.",
        ],
        links: [
            {
                label: "Set up Google’s connectors",
                url: "https://developers.google.com/workspace/guides/configure-mcp-servers",
            },
            {
                label: "Clients and secrets",
                url: "https://support.google.com/cloud/answer/15549257",
            },
        ],
    },
};

/** How to get a key, step by step. Closed until it's asked for. */
export const KeyGuide = ({ name }: { name: KeyName }) => {
    const { steps, links } = GUIDES[name];
    return (
        <Collapsible className="rounded-lg border text-sm">
            <CollapsibleTrigger className="group flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
                How to get it
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-3 px-3 pt-1 pb-3">
                <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-muted-foreground marker:text-foreground">
                    {steps.map((step) => (
                        <li key={step}>{step}</li>
                    ))}
                </ol>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {links.map(({ label, url }) => (
                        <button
                            key={url}
                            type="button"
                            className="inline-flex items-center gap-1 rounded-sm underline underline-offset-4 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => void act("openExternal", url)}
                        >
                            {label} <ExternalLinkIcon className="size-3" />
                        </button>
                    ))}
                </div>
            </CollapsibleContent>
        </Collapsible>
    );
};
