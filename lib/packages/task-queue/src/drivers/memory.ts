import type { Task, TaskQueue } from "../task-queue";

const RETRY_AFTER_MS = [1000, 3000, 10_000, 30_000, 60_000];
/** What `setTimeout` takes. */
const MAX_AHEAD_MS = 24 * 24 * 60 * 60_000;

/** For development only: lost when the process stops, and open to anyone. */
export const memoryQueue = ({ host }: URL): TaskQueue => {
    const timers = new Set<NodeJS.Timeout>();

    const later = (task: Task, wait: number, attempt = 0) => {
        const timer = setTimeout(() => {
            timers.delete(timer);
            void send(task, attempt);
        }, wait);
        timers.add(timer);
    };

    const send = async (task: Task, attempt: number) => {
        const response = await fetch(`http://${host}${task.path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(task.body ?? {}),
        }).catch(() => null);
        if (response?.ok) return;
        const wait = RETRY_AFTER_MS[attempt];
        if (wait === undefined) console.warn(`${task.path} was given up`);
        else later(task, wait, attempt + 1);
    };

    return {
        add: (task) => {
            const wait = (task.at?.getTime() ?? 0) - Date.now();
            later(task, Math.min(Math.max(wait, 0), MAX_AHEAD_MS));
            return Promise.resolve();
        },
        isCaller: () => Promise.resolve(true),
        close: () => timers.forEach(clearTimeout),
    };
};
