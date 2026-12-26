/**
 * Who a connector is an account at. The MCP servers are those that let any app
 * register, as Kuma does when the user connects one. Others can still be added
 * by their address.
 */
export const CATEGORIES = [
    "Google",
    "Work",
    "Code and cloud",
    "Data",
    "Business",
    "Web and design",
] as const;

export interface ConnectorProvider {
    id: string;
    name: string;
    description: string;
    category: (typeof CATEGORIES)[number];
    /** Shown before the user looks for anything. */
    popular?: boolean;
    setup:
        | { by: "mcp"; url: string }
        /** One address per Grafana. */
        | { by: "grafana" }
        | { by: "github" | "kubernetes" }
        | { by: "cli"; binary: string; variables: string[] };
    /** The tool of its server that says whose account it is. */
    whoAmI?: { tool: string; args: Record<string, unknown> };
}

const mcp = (url: string) => ({ by: "mcp", url }) as const;

// Google's `/mcp/v1self` is for apps that don't show its own approval forms: here
// the profile and the approval cards decide.
export const CONNECTOR_PROVIDERS: ConnectorProvider[] = [
    {
        id: "gmail",
        name: "Gmail",
        description: "Mail",
        category: "Google",
        popular: true,
        setup: mcp("https://gmailmcp.googleapis.com/mcp/v1self"),
    },
    {
        id: "google-drive",
        name: "Google Drive",
        description: "Files and folders",
        category: "Google",
        popular: true,
        setup: mcp("https://drivemcp.googleapis.com/mcp/v1self"),
    },
    {
        id: "google-calendar",
        name: "Google Calendar",
        description: "Events",
        category: "Google",
        popular: true,
        setup: mcp("https://calendarmcp.googleapis.com/mcp/v1self"),
    },

    {
        id: "notion",
        name: "Notion",
        description: "Pages and databases",
        category: "Work",
        popular: true,
        setup: mcp("https://mcp.notion.com/mcp"),
        whoAmI: { tool: "notion-get-users", args: { user_id: "self" } },
    },
    {
        id: "linear",
        name: "Linear",
        description: "Issues and projects",
        category: "Work",
        popular: true,
        setup: mcp("https://mcp.linear.app/mcp"),
        whoAmI: { tool: "get_user", args: { query: "me" } },
    },
    {
        id: "atlassian",
        name: "Atlassian",
        description: "Jira and Confluence",
        category: "Work",
        popular: true,
        setup: mcp("https://mcp.atlassian.com/v1/mcp"),
        whoAmI: { tool: "atlassianUserInfo", args: {} },
    },
    {
        id: "monday",
        name: "monday.com",
        description: "Boards and items",
        category: "Work",
        setup: mcp("https://mcp.monday.com/mcp"),
    },
    {
        id: "todoist",
        name: "Todoist",
        description: "Tasks and projects",
        category: "Work",
        setup: mcp("https://ai.todoist.net/mcp"),
        whoAmI: { tool: "user-info", args: {} },
    },
    {
        id: "calendly",
        name: "Calendly",
        description: "Meetings and availability",
        category: "Work",
        setup: mcp("https://mcp.calendly.com"),
    },
    {
        id: "dropbox",
        name: "Dropbox",
        description: "Files and folders",
        category: "Work",
        setup: mcp("https://mcp.dropbox.com/mcp"),
    },
    {
        id: "granola",
        name: "Granola",
        description: "Meeting notes",
        category: "Work",
        setup: mcp("https://mcp.granola.ai/mcp"),
    },
    {
        id: "fireflies",
        name: "Fireflies",
        description: "Meeting transcripts",
        category: "Work",
        setup: mcp("https://api.fireflies.ai/mcp"),
    },
    {
        id: "zapier",
        name: "Zapier",
        description: "Actions in many other apps",
        category: "Work",
        setup: mcp("https://mcp.zapier.com/api/mcp/mcp"),
    },

    {
        id: "github",
        name: "GitHub",
        description: "Repositories, with gh and git",
        category: "Code and cloud",
        popular: true,
        setup: { by: "github" },
    },
    {
        id: "grafana",
        name: "Grafana",
        description: "Dashboards, logs and alerts",
        category: "Code and cloud",
        popular: true,
        setup: { by: "grafana" },
    },
    {
        id: "sentry",
        name: "Sentry",
        description: "Errors and issues",
        category: "Code and cloud",
        popular: true,
        setup: mcp("https://mcp.sentry.dev/mcp"),
        whoAmI: { tool: "whoami", args: {} },
    },
    {
        id: "kubernetes",
        name: "Kubernetes",
        description: "A cluster, with kubectl",
        category: "Code and cloud",
        popular: true,
        setup: { by: "kubernetes" },
    },
    {
        id: "cloudflare",
        name: "Cloudflare",
        description: "Workers, DNS and storage",
        category: "Code and cloud",
        popular: true,
        setup: mcp("https://mcp.cloudflare.com/mcp"),
    },
    {
        id: "aws",
        name: "AWS",
        description: "Amazon Web Services, with aws",
        category: "Code and cloud",
        setup: {
            by: "cli",
            binary: "aws",
            variables: [
                "AWS_ACCESS_KEY_ID",
                "AWS_SECRET_ACCESS_KEY",
                "AWS_DEFAULT_REGION",
            ],
        },
    },
    {
        id: "scaleway",
        name: "Scaleway",
        description: "Projects, with scw",
        category: "Code and cloud",
        setup: {
            by: "cli",
            binary: "scw",
            variables: [
                "SCW_ACCESS_KEY",
                "SCW_SECRET_KEY",
                "SCW_DEFAULT_ORGANIZATION_ID",
                "SCW_DEFAULT_PROJECT_ID",
            ],
        },
    },
    {
        id: "1password",
        name: "1Password",
        description: "Vaults and items, with op",
        category: "Code and cloud",
        setup: {
            by: "cli",
            binary: "op",
            variables: ["OP_SERVICE_ACCOUNT_TOKEN"],
        },
    },
    {
        id: "datadog",
        name: "Datadog",
        description: "Metrics, logs and monitors",
        category: "Code and cloud",
        setup: mcp("https://mcp.datadoghq.com/api/unstable/mcp-server/mcp"),
    },
    {
        id: "netlify",
        name: "Netlify",
        description: "Sites and deploys",
        category: "Code and cloud",
        setup: mcp("https://netlify-mcp.netlify.app/mcp"),
    },
    {
        id: "railway",
        name: "Railway",
        description: "Projects and deploys",
        category: "Code and cloud",
        setup: mcp("https://mcp.railway.com"),
    },
    {
        id: "buildkite",
        name: "Buildkite",
        description: "Pipelines and builds",
        category: "Code and cloud",
        setup: mcp("https://mcp.buildkite.com/mcp"),
    },
    {
        id: "context7",
        name: "Context7",
        description: "Documentation of libraries",
        category: "Code and cloud",
        setup: mcp("https://mcp.context7.com/mcp"),
    },
    {
        id: "deepwiki",
        name: "DeepWiki",
        description: "Questions about public repositories",
        category: "Code and cloud",
        setup: mcp("https://mcp.deepwiki.com/mcp"),
    },

    {
        id: "neon",
        name: "Neon",
        description: "Postgres databases",
        category: "Data",
        setup: mcp("https://mcp.neon.tech/mcp"),
    },
    {
        id: "planetscale",
        name: "PlanetScale",
        description: "Databases",
        category: "Data",
        setup: mcp("https://mcp.pscale.dev/mcp/planetscale"),
    },
    {
        id: "airtable",
        name: "Airtable",
        description: "Bases and records",
        category: "Data",
        setup: mcp("https://mcp.airtable.com/mcp"),
    },
    {
        id: "posthog",
        name: "PostHog",
        description: "Product analytics",
        category: "Data",
        setup: mcp("https://mcp.posthog.com/mcp"),
    },
    {
        id: "mixpanel",
        name: "Mixpanel",
        description: "Product analytics",
        category: "Data",
        setup: mcp("https://mcp.mixpanel.com/mcp"),
    },
    {
        id: "amplitude",
        name: "Amplitude",
        description: "Product analytics",
        category: "Data",
        setup: mcp("https://mcp.amplitude.com/mcp"),
    },
    {
        id: "hex",
        name: "Hex",
        description: "Data notebooks",
        category: "Data",
        setup: mcp("https://app.hex.tech/mcp"),
    },
    {
        id: "airbyte",
        name: "Airbyte",
        description: "Data pipelines",
        category: "Data",
        setup: mcp("https://mcp.airbyte.com/mcp"),
    },
    {
        id: "exa",
        name: "Exa",
        description: "Web search",
        category: "Data",
        setup: mcp("https://mcp.exa.ai/mcp"),
    },

    {
        id: "stripe",
        name: "Stripe",
        description: "Payments and customers",
        category: "Business",
        popular: true,
        setup: mcp("https://mcp.stripe.com"),
        whoAmI: { tool: "get_stripe_account_info", args: {} },
    },
    {
        id: "paypal",
        name: "PayPal",
        description: "Payments and invoices",
        category: "Business",
        setup: mcp("https://mcp.paypal.com/mcp"),
    },
    {
        id: "square",
        name: "Square",
        description: "Sales and customers",
        category: "Business",
        setup: mcp("https://mcp.squareup.com/mcp"),
    },
    {
        id: "qonto",
        name: "Qonto",
        description: "Business account",
        category: "Business",
        setup: mcp("https://mcp.qonto.com/mcp"),
    },
    {
        id: "mercury",
        name: "Mercury",
        description: "Business account",
        category: "Business",
        setup: mcp("https://mcp.mercury.com/mcp"),
    },
    {
        id: "ramp",
        name: "Ramp",
        description: "Expenses and cards",
        category: "Business",
        setup: mcp("https://ramp-mcp-remote.ramp.com/mcp"),
    },
    {
        id: "intercom",
        name: "Intercom",
        description: "Customer conversations",
        category: "Business",
        setup: mcp("https://mcp.intercom.com/mcp"),
    },

    {
        id: "canva",
        name: "Canva",
        description: "Designs",
        category: "Web and design",
        setup: mcp("https://mcp.canva.com/mcp"),
    },
    {
        id: "gamma",
        name: "Gamma",
        description: "Presentations",
        category: "Web and design",
        setup: mcp("https://mcp.gamma.app/mcp"),
    },
    {
        id: "webflow",
        name: "Webflow",
        description: "Sites and their content",
        category: "Web and design",
        setup: mcp("https://mcp.webflow.com/mcp"),
    },
    {
        id: "wix",
        name: "Wix",
        description: "Sites and their content",
        category: "Web and design",
        setup: mcp("https://mcp.wix.com/mcp"),
    },
    {
        id: "sanity",
        name: "Sanity",
        description: "Structured content",
        category: "Web and design",
        setup: mcp("https://mcp.sanity.io"),
    },
    {
        id: "cloudinary",
        name: "Cloudinary",
        description: "Images and videos",
        category: "Web and design",
        setup: mcp("https://asset-management.mcp.cloudinary.com/mcp"),
    },
    {
        id: "bitly",
        name: "Bitly",
        description: "Short links",
        category: "Web and design",
        setup: mcp("https://api-ssl.bitly.com/v4/mcp"),
    },
];

export const connectorProvider = (
    id: string | null,
): ConnectorProvider | undefined =>
    CONNECTOR_PROVIDERS.find((p) => p.id === id);

const GRAFANA = "https://mcp.grafana.com/mcp/";

/** The address of a Grafana's server. Null: this isn't one of Grafana Cloud. */
export const grafanaUrl = (text: string): string | null => {
    const host = text
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "")
        .replace(/\.grafana\.net$/, "");
    return /^[a-z0-9-]+$/.test(host) ? `${GRAFANA}${host}.grafana.net` : null;
};

export const grafanaStack = (url: string): string | null =>
    url.startsWith(GRAFANA) ? url.slice(GRAFANA.length) || null : null;

export const providerOfUrl = (url: string): ConnectorProvider | undefined => {
    const { host } = new URL(url);
    return host === new URL(GRAFANA).host
        ? connectorProvider("grafana")
        : CONNECTOR_PROVIDERS.find(
              ({ setup }) =>
                  setup.by === "mcp" && new URL(setup.url).host === host,
          );
};

export const providerOfBinary = (
    binary: string,
): ConnectorProvider | undefined =>
    CONNECTOR_PROVIDERS.find(
        ({ setup }) => setup.by === "cli" && setup.binary === binary,
    );

/** What `query` finds, those whose name starts with it first. */
export const searchProviders = (query: string): ConnectorProvider[] => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const starts = ({ name }: ConnectorProvider) =>
        name.toLowerCase().startsWith(words[0] ?? "");
    return CONNECTOR_PROVIDERS.filter(({ name, description, category }) => {
        const text = `${name} ${description} ${category}`.toLowerCase();
        return words.every((word) => text.includes(word));
    }).sort((a, b) => Number(starts(b)) - Number(starts(a)));
};
