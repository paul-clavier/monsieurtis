import type { Connector } from "#shared/types";
import type { StoredSession } from "../store";

/** A tool as the model sees it. */
export interface AgentTool {
    name: string;
    label: string;
    description: string;
    /** JSON Schema. */
    parameters: Record<string, unknown>;
    /** Found through a search instead of being declared to the model. */
    deferred?: boolean;
}

export interface ToolContext {
    session: StoredSession;
    /** The folder the session works in, always a real one. */
    folder: string;
    signal: AbortSignal;
}

export interface HostedTool extends AgentTool {
    /** The tools of the connector this one needs, given its arguments. */
    grants: string[];
    grantFor: (args: Record<string, unknown>) => string;
    /** What the user reads before allowing a call. */
    describe: (args: Record<string, unknown>, session: StoredSession) => string;
    run: (
        args: Record<string, unknown>,
        context: ToolContext,
    ) => Promise<string>;
}

export interface HostedConnector {
    info: Connector;
    tools: HostedTool[];
}

export const objectSchema = (
    properties: Record<string, unknown>,
    required: string[] = [],
) => ({ type: "object", properties, required, additionalProperties: false });

export const text = (description: string) => ({ type: "string", description });
