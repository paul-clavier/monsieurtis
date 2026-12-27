import type { AgentEvent } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { AgentTask } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import type { IncomingMessage, Server } from "node:http";
import { createServer } from "node:http";

const LONGEST_BODY = 200_000;

export type Answer = (
    task: AgentTask,
    signal: AbortSignal,
) => AsyncIterable<AgentEvent>;

/** `POST /ask`: a line of JSON for each event, as they come. */
export const createAgentServer = (answer: Answer): Server =>
    createServer((request, response) => {
        void (async () => {
            if (request.method !== "POST" || request.url !== "/ask") {
                response.writeHead(404).end();
                return;
            }
            const task = await readTask(request);
            if (!task) {
                response.writeHead(400).end();
                return;
            }
            const controller = new AbortController();
            response.on("close", () => controller.abort());
            response.writeHead(200, {
                "Content-Type": "application/x-ndjson",
                "Cache-Control": "no-store",
            });
            const send = (event: AgentEvent) =>
                response.write(`${JSON.stringify(event)}\n`);
            try {
                for await (const event of answer(task, controller.signal)) {
                    send(event);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error(error);
                    send({
                        type: "error",
                        message: "Something went wrong. Try again in a moment.",
                    });
                }
            }
            response.end();
        })().catch((error: unknown) => {
            console.error(error);
            response.destroy();
        });
    });

async function readTask(request: IncomingMessage): Promise<AgentTask | null> {
    let body = "";
    request.setEncoding("utf8");
    for await (const chunk of request) {
        body += chunk;
        if (body.length > LONGEST_BODY) return null;
    }
    try {
        return AgentTask.parse(JSON.parse(body));
    } catch {
        return null;
    }
}
