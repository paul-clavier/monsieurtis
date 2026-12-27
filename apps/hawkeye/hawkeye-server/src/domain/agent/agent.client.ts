import type {
    AgentEvent,
    AgentTask,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";

export interface AgentClient {
    isAvailable: boolean;
    ask: (task: AgentTask, signal: AbortSignal) => AsyncIterable<AgentEvent>;
}
