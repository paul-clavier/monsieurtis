export interface Prompt {
    text: string;
    images: { type: "image"; mimeType: string; data: string }[];
}

/** The program that runs a session: Pi, or Claude Code. */
export interface AgentProcess {
    /** Sent during a run, it reaches the agent mid-run. */
    send: (prompt: Prompt) => Promise<void>;
    /** Returns the messages that were waiting. */
    stop: () => Promise<string[]>;
    kill: () => void;
    /** It ended or is ending: the next message needs another one. */
    readonly spent: boolean;
}
