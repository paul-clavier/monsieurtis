import type { AskAgent } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { AgentEvent } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { queryOptions } from "@tanstack/react-query";
import { get } from "./http";
import { sendSignedIn } from "./signed-in";

export const agentQuery = queryOptions({
    queryKey: ["agent"],
    queryFn: ({ signal }) => get<{ isAvailable: boolean }>("/agent", signal),
    staleTime: 60_000,
});

/** What it does and says, as it comes. */
export async function* askAgent(
    question: AskAgent,
    signal: AbortSignal,
): AsyncGenerator<AgentEvent> {
    const response = await sendSignedIn("/agent/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(question),
        signal,
    });
    const reader = response
        .body!.pipeThrough(new TextDecoderStream())
        .getReader();
    let rest = "";
    for (;;) {
        const { done, value = "" } = await reader.read();
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const line of lines) {
            if (line) yield AgentEvent.parse(JSON.parse(line));
        }
        if (done) return;
    }
}
