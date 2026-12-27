import type { AgentClient } from "@/domain/agent/agent.client";
import {
    AgentEvent,
    type AgentTask,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { Logger } from "@nestjs/common";

/** With the time it takes to wake up. */
const LONGEST_MS = 150_000;
/** The rows of a query are on one line. */
const LONGEST_LINE = 4_000_000;
const FAILED: AgentEvent = {
    type: "error",
    message: "The agent didn't answer. Try again in a moment.",
};

/** An agent that runs elsewhere, behind HTTP: a line of JSON for each event. */
export class HttpAgentClient implements AgentClient {
    private readonly logger = new Logger(HttpAgentClient.name);

    constructor(
        private readonly url: string | undefined,
        private readonly token: string | undefined,
    ) {}

    get isAvailable(): boolean {
        return !!this.url;
    }

    async *ask(
        task: AgentTask,
        signal: AbortSignal,
    ): AsyncGenerator<AgentEvent> {
        try {
            const response = await fetch(`${this.url}/ask`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(this.token && {
                        Authorization: `Bearer ${this.token}`,
                    }),
                },
                body: JSON.stringify(task),
                // Our token isn't for another address.
                redirect: "error",
                signal: AbortSignal.any([
                    signal,
                    AbortSignal.timeout(LONGEST_MS),
                ]),
            });
            if (!response.ok || !response.body) {
                throw new Error(`The agent answered ${response.status}`);
            }
            for await (const line of linesOf(response.body)) {
                // It read what people wrote: only what we know goes through.
                yield AgentEvent.parse(JSON.parse(line));
            }
        } catch (error) {
            if (signal.aborted) return;
            this.logger.error(error);
            yield FAILED;
        }
    }
}

async function* linesOf(
    body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
    const decoder = new TextDecoder();
    let rest = "";
    for await (const chunk of body) {
        const lines = (rest + decoder.decode(chunk, { stream: true })).split(
            "\n",
        );
        rest = lines.pop()!;
        if (rest.length > LONGEST_LINE) throw new Error("A line is too long");
        yield* lines.filter(Boolean);
    }
    if (rest) yield rest;
}
